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

    OUT.mkdir(exist_ok=True)
    for df, name in ((inc, "incidents.csv"), (aud, "audits.csv")):
        df = df.copy()
        df["date"] = (df["date"] + shift).dt.strftime("%Y-%m-%d")
        df["org_name"] = df["org_id"].map(ORG_NAMES).fillna(df["org_name"])
        df.to_csv(OUT / name, index=False)
        print(name, len(df), df["date"].min(), "…", df["date"].max())


if __name__ == "__main__":
    main()
