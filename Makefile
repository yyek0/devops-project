.PHONY: up down logs restart

# Включаем сам Докер в системе и поднимаем контейнеры
up:
	@echo "Запускаем службу Docker и поднимаем проект..."
	sudo systemctl start docker
	sudo docker compose up -d
	@echo "Бэкенд лендинга готов к работе!"

# Аккуратно тушим контейнеры
down:
	@echo "Останавливаем проект..."
	sudo docker compose down
	@echo "Проект остановлен. Можно отдыхать!"

# Следить за логами бэкенда в реальном времени (выход на Ctrl+C)
logs:
	sudo docker logs -f stroydom_backend

# Быстро перезагрузить проект, если внес изменения
restart: down up

front:
	@echo "Запускаем фронтенд..."
	cd frontend && npm run dev

# УЛЬТИМАТИВНАЯ КОМАНДА: Запустить всё вместе
# (Сначала поднимает Докер в фоне, затем запускает фронт в текущем окне)
dev: up
	@echo "Запускаем фронтенд..."
	cd frontend && npm run dev

ngrok: 
	ngrok http 5173 --host-header="localhost:5173"