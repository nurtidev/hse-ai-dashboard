"""
Собирает демо-набор data/demo/{incidents,audits}.csv из синтетики (*_synth.csv).

- Названия организаций нейтральные: никаких реальных заказчиков.
- Даты сдвигаются так, чтобы последняя запись была «вчера» относительно --end
  (по умолчанию сегодня): демо всегда выглядит живым.

Запуск: python data/make_demo.py [--end 2026-12-10]
"""
from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).parent
OUT = HERE / "demo"

ORG_NAMES = {
    "org_01": "Основное производство",
}


# Шаблоны описаний по типам: {loc} — место, {shift} — смена, {eq} — оборудование, {n} — номер бригады.
# В синтетике всего 30 текстов на 600 записей, в списках это выглядит как копипаста.
DESC_TEMPLATES = {
    "Опасная ситуация": [
        "{loc}, {shift}: при обходе обнаружено отсутствие ограждения открытого проёма, работы приостановлены.",
        "{loc}: бригада №{n} начала работы без наряда-допуска, работы остановлены мастером участка.",
        "{loc}, {shift}: незакреплённые баллоны с газом в зоне проезда техники.",
        "{loc}: захламлён эвакуационный проход у {eq}, доступ к огнетушителю перекрыт.",
        "{loc}, {shift}: работник находился в зоне действия грузоподъёмного механизма без каски.",
        "{loc}: обнаружена утечка на фланцевом соединении {eq}, зона ограждена.",
    ],
    "Near-miss": [
        "{loc}, {shift}: водитель спецтехники не заметил пешехода при движении задним ходом, наезд предотвращён сигналом.",
        "{loc}: оборвавшийся строп при подъёме груза, людей в опасной зоне не было.",
        "{loc}, {shift}: искрение в электрощитовой при осмотре — отключение предотвратило возгорание.",
        "{loc}: включение {eq} при открытом дренажном вентиле, остановлено оператором.",
        "{loc}, {shift}: падение инструмента с высоты 4 м рядом с работником бригады №{n}.",
        "{loc}: срабатывание газоанализатора у {eq}, персонал выведен до проветривания.",
    ],
    "Авария оборудования": [
        "{loc}, {shift}: выход из строя {eq} из-за износа подшипникового узла, простой участка.",
        "{loc}: разгерметизация фланцевого соединения {eq}, аварийная остановка.",
        "{loc}, {shift}: неисправность предохранительного клапана на ёмкости под давлением.",
        "{loc}: отказ системы управления {eq}, переход на ручной режим.",
        "{loc}, {shift}: перегрев и остановка {eq} при работе с превышением нагрузки.",
    ],
    "Микротравма": [
        "{loc}, {shift}: порез руки при работе с металлическими заготовками без перчаток (бригада №{n}).",
        "{loc}: засорение глаза стружкой при работе без защитных очков.",
        "{loc}, {shift}: ушиб пальца при ручном перемещении деталей {eq}.",
        "{loc}: лёгкий ожог руки при контакте с горячей поверхностью {eq}.",
        "{loc}, {shift}: растяжение при подъёме груза без помощи напарника.",
    ],
    "Экологическое нарушение": [
        "{loc}: нарушение режима работы факельной установки, превышение выбросов.",
        "{loc}, {shift}: несанкционированный слив буровых отходов вне шламового амбара.",
        "{loc}: разлив нефтепродуктов около 50 л при перекачке через {eq}, место локализовано.",
        "{loc}, {shift}: отходы размещены вне оборудованной площадки накопления.",
        "{loc}: утечка химреагента из повреждённой тары, грунт собран и вывезен.",
    ],
    "НС (несчастный случай)": [
        "{loc}, {shift}: падение работника с высоты при монтаже, страховочная привязь не была закреплена.",
        "{loc}: травма руки при обслуживании {eq} без блокировки (LOTO не выполнен).",
        "{loc}, {shift}: работник бригады №{n} получил травму ноги при перемещении груза краном.",
        "{loc}: термический ожог при ремонте {eq} без отключения подачи пара.",
        "{loc}, {shift}: наезд спецтехники на работника в зоне погрузки, госпитализация.",
    ],
}
# Причины по типу: шаблон описания и причина должны говорить об одном и том же
CAUSES = {
    "Опасная ситуация": ["Отсутствие ограждений", "Работа без наряда-допуска", "Некорректное хранение баллонов",
                         "Захламлённость рабочей зоны", "Нахождение в опасной зоне", "Негерметичность соединения"],
    "Near-miss": ["Несоблюдение дистанции", "Износ грузозахватных приспособлений", "Неисправность электрооборудования",
                  "Нарушение процедур LOTO", "Незакреплённый инструмент на высоте", "Загазованность"],
    "Авария оборудования": ["Износ оборудования", "Коррозия трубопровода", "Нарушение регламента ТО",
                            "Неисправность системы управления", "Перегрузка оборудования"],
    "Микротравма": ["Отсутствие СИЗ", "Отсутствие СИЗ", "Нарушение правил перемещения грузов",
                    "Нарушение технологии", "Нарушение правил перемещения грузов"],
    "Экологическое нарушение": ["Нарушение технологии", "Нарушение обращения с отходами", "Разлив нефтепродуктов",
                                "Нарушение обращения с отходами", "Утечка химических веществ"],
    "НС (несчастный случай)": ["Работа на высоте без страховки", "Нарушение процедур LOTO", "Нарушение ППР",
                               "Нарушение процедур LOTO", "Несоблюдение дистанции"],
}

EQUIPMENT = ["центробежного насоса", "компрессора К-2", "запорной арматуры", "сепаратора",
             "станка-качалки", "трансформатора", "дизель-генератора", "теплообменника",
             "буровой лебёдки", "газового котла", "мостового крана", "линии подачи реагента"]


def _diversify_descriptions(inc: pd.DataFrame) -> pd.DataFrame:
    rng = np.random.default_rng(7)
    inc = inc.copy()
    out, causes = [], []
    for _, r in inc.iterrows():
        tpl = DESC_TEMPLATES.get(r["type"])
        if not tpl:
            out.append(r["description"])
            causes.append(r["cause"])
            continue
        hour = int(str(r.get("time", "12:00")).split(":")[0] or 12)
        shift = "дневная смена" if 8 <= hour < 20 else "ночная смена"
        k = int(rng.integers(len(tpl)))
        out.append(tpl[k].format(
            loc=r["location"], shift=shift, eq=EQUIPMENT[rng.integers(len(EQUIPMENT))], n=int(rng.integers(1, 13)),
        ))
        pool = CAUSES[r["type"]]
        causes.append(pool[k % len(pool)])  # причина соответствует выбранному шаблону
    inc["description"] = out
    inc["cause"] = causes
    return inc


LEAD_MONTHS = 3      # нарушения растут за ~3 месяца до всплеска происшествий
SIGNAL_K = 1.2       # сколько доп. нарушений на одно «лишнее» происшествие


def _add_leading_signal(inc: pd.DataFrame, aud: pd.DataFrame) -> pd.DataFrame:
    """
    Демо должно показывать то, что продукт находит на реальных данных: рост нарушений
    в поведенческих аудитах опережает рост происшествий. В синтетике этой связи нет,
    поэтому за LEAD_MONTHS до месяцев с повышенным числом происшествий добавляем
    нарушения той же организации (копии существующих наблюдений с новой датой).
    """
    rng = np.random.default_rng(42)
    inc_m = inc.assign(m=inc["date"].dt.to_period("M"))
    per_org = inc_m.groupby(["m", "org_id"]).size()
    monthly = inc_m.groupby("m").size()
    mean = monthly.mean()
    viol = aud[aud["obs_type"] == "Нарушение"]
    extra = []
    for month, count in monthly.items():
        surplus = count - mean
        if surplus <= 0:
            continue
        target = month - LEAD_MONTHS
        n = int(round(surplus * SIGNAL_K))
        orgs = per_org.loc[month]
        for org_id in rng.choice(orgs.index, size=n, p=(orgs / orgs.sum()).values):
            pool = viol[viol["org_id"] == org_id]
            row = (pool if len(pool) else viol).sample(1, random_state=int(rng.integers(1e9))).iloc[0].copy()
            day = int(rng.integers(1, target.days_in_month + 1))
            row["date"] = pd.Timestamp(target.year, target.month, day)
            row["id"] = f"demo-{len(extra):05d}"
            row["resolved"] = rng.choice(["Устранено", "В работе", "Просрочено"], p=[0.5, 0.3, 0.2])
            extra.append(row)
    out = pd.concat([aud, pd.DataFrame(extra)], ignore_index=True).sort_values("date")
    print(f"опережающий сигнал: +{len(extra)} нарушений за {LEAD_MONTHS} мес. до всплесков")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--end", default=date.today().isoformat())
    args = ap.parse_args()
    end = date.fromisoformat(args.end) - timedelta(days=1)

    inc = pd.read_csv(HERE / "incidents_synth.csv", parse_dates=["date"])
    aud = pd.read_csv(HERE / "korgau_synth.csv", parse_dates=["date"])
    # Только синтетические организации: в incidents_synth.csv затесалась реальная строка
    # из данных хакатона (без организации, с ФИО) — в демо её быть не должно.
    synth_orgs = {f"org_0{i}" for i in range(1, 8)}
    inc = inc[inc["org_id"].isin(synth_orgs) & inc["org_name"].notna()]
    aud = aud[aud["org_id"].isin(synth_orgs) & aud["org_name"].notna()]
    last = max(inc["date"].max(), aud["date"].max()).date()
    shift = pd.Timedelta(days=(end - last).days)

    aud = _add_leading_signal(inc, aud)
    inc = _diversify_descriptions(inc)

    OUT.mkdir(exist_ok=True)
    for df, name in ((inc, "incidents.csv"), (aud, "audits.csv")):
        df = df.copy()
        df["date"] = (df["date"] + shift).dt.strftime("%Y-%m-%d")
        df["org_name"] = df["org_id"].map(ORG_NAMES).fillna(df["org_name"])
        df.to_csv(OUT / name, index=False)
        print(name, len(df), df["date"].min(), "…", df["date"].max())


if __name__ == "__main__":
    main()
