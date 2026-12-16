import json
import math
import os
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

api = "http://127.0.0.1:" + os.getenv("API_PORT", "8080")
prom = "http://127.0.0.1:" + os.getenv("PROM_PORT", "9090")
lead = {"name": "Demo", "phone": "+70000000000", "consent": True}
duration, rps = 60, 10


def request(path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = Request(api + path, body, {"Content-Type": "application/json"})
    start = time.perf_counter()
    try:
        with urlopen(req, timeout=5) as response:
            status = response.status
            raw = response.read()
            if status == 201 and not json.loads(raw)["data"]["id"]:
                status = 0
    except HTTPError as error:
        status = error.code
        error.close()
    except (OSError, ValueError, KeyError, TypeError):
        status = 0
    return status, 1000 * (time.perf_counter() - start)


def check_stack():
    for path, data, expected in [
        ("/health", None, 200),
        ("/api/leads", lead, 201),
        ("/api/leads", dict(lead, consent=False), 400),
        ("/api/leads", dict(lead, phone="x"), 400),
        ("/api/leads", None, 401),
    ]:
        status, _ = request(path, data)
        print(path, status, flush=True)
        if status != expected:
            raise RuntimeError(f"{path}: expected {expected}, got {status}")
    for _ in range(20):
        with urlopen(prom + '/api/v1/query?query=up', timeout=4) as response:
            results = json.load(response)["data"]["result"]
        if {"leads", "health"} <= {r["metric"]["job"] for r in results if r["value"][1] == "1"}:
            return
        time.sleep(2)
    raise RuntimeError("Prometheus targets unavailable")


def run():
    check_stack()
    futures = []
    with ThreadPoolExecutor(max_workers=10) as pool:
        start = time.perf_counter()
        for i in range(duration * rps):
            time.sleep(max(0, start + i / rps - time.perf_counter()))
            args = ("/api/leads", lead) if i % 5 == 0 else ("/health", None)
            futures.append(pool.submit(request, *args))
        time.sleep(max(0, start + duration - time.perf_counter()))
    elapsed = time.perf_counter() - start
    rows = [f.result() for f in futures]
    report = ["# Нагрузочный тест", "",
              f"План — {duration} с при {rps} запросах/с. Фактически {elapsed:.2f} с, {len(rows)/elapsed:.2f} запроса/с.",
              "", "Проверка перед нагрузкой прошла. API вернул 200, 201, два ответа 400 и 401. Обе цели Prometheus доступны.",
              "", "| Сценарий | Запросы | Ошибки | Среднее, мс | p95, мс | Макс., мс |",
              "|---|---:|---:|---:|---:|---:|"]
    failures = 0
    for name, code in [("GET /health", 200), ("POST /api/leads", 201)]:
        group = [r for i, r in enumerate(rows) if (i % 5 == 0) == (code == 201)]
        times = sorted(t for _, t in group)
        errors = sum(status != code for status, _ in group)
        failures += errors
        p95 = times[math.ceil(0.95 * len(times)) - 1]
        report.append(f"| {name} | {len(group)} | {errors} | {sum(times)/len(times):.2f} | {p95:.2f} | {times[-1]:.2f} |")
    report.extend(["", f"Доля неожиданных ответов и сетевых сбоев — {failures/len(rows):.2%}.",
                   "Время измерено на клиенте до получения полного ответа. В статистику не входят предварительные проверки и опросы контейнеров.",
                   "Тест проверяет стабильность при заданной нагрузке. Предел пропускной способности не измерялся."])
    print(Counter(status for status, _ in rows))
    print("\n".join(report))
    Path("results").mkdir(exist_ok=True)
    Path("results/load.md").write_text("\n".join(report) + "\n", encoding="utf-8")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    run()
