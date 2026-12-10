"""
Единая точка доступа к Claude для всех роутеров: get_client().messages.create(...).

Два режима:
- ANTHROPIC_API_KEY задан → официальный Anthropic API (прод, живое демо).
- ключа нет, но установлен Claude Code CLI → локальный `claude -p` (демо на ноутбуке
  без ключа API). Ответ приводится к тому же виду: response.content[0].text.

Принудительно выбрать режим: LLM_BACKEND=api | cli.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from dataclasses import dataclass, field

import anthropic

_client = None


@dataclass
class _Block:
    text: str
    type: str = "text"


@dataclass
class _Response:
    content: list[_Block] = field(default_factory=list)


def _text_of(content) -> str:
    """content сообщения: строка или список блоков {type: text, text: ...}."""
    if isinstance(content, str):
        return content
    parts = []
    for b in content or []:
        if isinstance(b, dict) and b.get("type") == "text":
            parts.append(b.get("text", ""))
    return "\n".join(parts)


def _cli_model(model: str) -> str:
    m = (model or "").lower()
    if "haiku" in m:
        return "haiku"
    if "opus" in m:
        return "opus"
    return "sonnet"


class _CLIMessages:
    def __init__(self, exe: str, timeout: int):
        self._exe = exe
        self._timeout = timeout

    def create(self, *, model: str, messages: list, max_tokens: int = 1024, system=None, **_):
        # Одна реплика — передаём как есть; диалог — расшифровкой, последняя реплика пользователя в конце.
        if len(messages) == 1:
            prompt = _text_of(messages[0].get("content"))
        else:
            lines = []
            for m in messages:
                who = "Пользователь" if m.get("role") == "user" else "Ассистент"
                lines.append(f"{who}: {_text_of(m.get('content'))}")
            prompt = "История диалога:\n\n" + "\n\n".join(lines) + "\n\nОтветь на последнюю реплику пользователя."
        sys_prompt = _text_of(system) if system else "Ты — полезный ассистент. Отвечай по-русски."
        # Системный промпт — файлом, текст — через stdin в UTF-8: на Windows `claude` — это .cmd-обёртка,
        # и кириллица в аргументах командной строки портится.
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", suffix=".txt", delete=False) as f:
            f.write(sys_prompt)
            sys_file = f.name
        cmd = [
            self._exe, "-p", "--output-format", "json", "--tools", "",
            "--model", _cli_model(model), "--system-prompt-file", sys_file,
            "--no-session-persistence", "--strict-mcp-config",
        ]
        try:
            # Нейтральная рабочая папка: чтобы CLI не подхватил CLAUDE.md репозитория.
            proc = subprocess.run(
                cmd, input=prompt.encode("utf-8"), capture_output=True,
                timeout=self._timeout, cwd=tempfile.gettempdir(),
            )
        finally:
            os.unlink(sys_file)
        try:
            out = json.loads(proc.stdout.decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as e:
            err = proc.stderr.decode("utf-8", "replace")[:300]
            raise RuntimeError(f"claude CLI вернул не JSON (код {proc.returncode}): {err}") from e
        if out.get("is_error"):
            raise RuntimeError(f"claude CLI: {out.get('result') or out.get('subtype')}")
        return _Response(content=[_Block(text=out.get("result", ""))])


class _CLIClient:
    # Режим для роутеров: в CLI нет tool use и usage (токены/стоимость в журнале ИИ — null).
    # Чат в этом режиме сам выполняет инструменты и кладёт результаты в промпт (routers/chat.py).
    backend = "cli"

    def __init__(self, exe: str, timeout: int = 180):
        self.messages = _CLIMessages(exe, timeout)


def backend_name() -> str:
    forced = os.environ.get("LLM_BACKEND", "").lower()
    if forced in ("api", "cli"):
        return forced
    if os.environ.get("ANTHROPIC_API_KEY"):
        return "api"
    if shutil.which("claude"):
        return "cli"
    return "none"


def get_client():
    """Клиент с интерфейсом anthropic.Anthropic: .messages.create(...) → .content[0].text."""
    global _client
    if _client is None:
        mode = backend_name()
        if mode == "api":
            key = os.environ.get("ANTHROPIC_API_KEY")
            if not key:
                raise RuntimeError("LLM_BACKEND=api, но ANTHROPIC_API_KEY не задан")
            _client = anthropic.Anthropic(api_key=key)
            _client.backend = "api"  # чат: настоящий tool use (ai_tools.api_tool_loop)
        elif mode == "cli":
            exe = shutil.which("claude")
            if not exe:
                raise RuntimeError("LLM_BACKEND=cli, но claude CLI не найден в PATH")
            _client = _CLIClient(exe)
        else:
            raise RuntimeError("Нет доступа к Claude: задайте ANTHROPIC_API_KEY или установите Claude Code CLI")
    return _client
