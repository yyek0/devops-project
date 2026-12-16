.PHONY: up down logs restart check load

up:
	docker compose up -d --build --wait

down:
	docker compose down

logs:
	docker compose logs -f app

restart: down up

check:
	cd backend && go vet ./... && go test ./...

load:
	python3 tests/load.py
