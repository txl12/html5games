"""V3. Compare attack-only and skill-first tactics. Passives apply to both. No live saves touched."""
from pathlib import Path
from statistics import mean
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import engine
from test_game import commands


def game(job, deputy, formation, stage, seed, tactical):
    player = engine.create("试锋", job, deputy, formation)
    # Fixed reference deputy so aptitude draws cannot mask changes in combat logic.
    player["deputyData"][deputy].update(aptitude=94, aptitudes=dict.fromkeys(engine.STATS, 94),
                                         growthRate=90)
    battle = engine.begin(player, stage, "test")
    while battle["status"] == "active":
        if tactical:
            orders = commands(battle)["orders"]
        else:
            units = battle["units"]
            target = "e2" if units[3]["hp"] else "e1"
            orders = [dict(actor=u["id"], target=target, action="attack")
                      for u in units[:2] if u["hp"]]
        engine.step(player, battle, seed, orders)
    return battle["status"] == "win", battle["round"]


def summary(seeds=24):
    print("stage   style       wins   total   win_rate  mean_rounds  pair_rounds")
    for stage in engine.STAGES:
        for tactical in (False, True):
            results = []
            rounds = []
            for job in engine.JOBS:
                for deputy in engine.DEPUTIES:
                    pair = [game(job, deputy, f, stage, seed, tactical)
                            for f in engine.FORMATIONS for seed in range(seeds)]
                    rounds.append(mean(r for _, r in pair))
                    results.extend(pair)
            wins, turns = zip(*results)
            strategy = "skill" if tactical else "attack"
            print(f"{stage:7} {strategy:9} {sum(wins):5d} {len(wins):7d} {mean(wins):10.1%}"
                  f" {mean(turns):12.2f}  {min(rounds):.2f}–{max(rounds):.2f}")


if __name__ == "__main__":
    summary()
