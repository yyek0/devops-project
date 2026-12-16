# Сервис заявок

[![CI](https://github.com/yyek0/devops-project/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/yyek0/devops-project/actions/workflows/ci.yml) · [Отчёт и результаты проверок](REPORT.md)

Учебная версия собственного проекта [Домобетон](https://github.com/yyek0/domobeton-website) на базе [исходного снимка](https://github.com/yyek0/devops-project/tree/cc864277dec7aae48eb9a359802f38bee5eed736). Для запуска достаточно этого репозитория. Сайт принимает заявку, Go API проверяет данные и сохраняет запись в PostgreSQL. Отправка в рабочие таблицы и уведомления отключена.

## Запуск

Нужны Git и работающий Docker с Compose v2 для Linux-контейнеров. При первом запуске нужен интернет для загрузки зависимостей.

~~~sh
git clone https://github.com/yyek0/devops-project.git
cd devops-project
docker compose up -d --build --wait
~~~

При первом старте сервис `init` генерирует случайный пароль в отдельном томе и завершается с кодом 0. API ждёт готовности PostgreSQL и применяет миграции. Заполнять .env не требуется.

| Компонент | Куда зайти | Что проверить |
|---|---|---|
| Сайт | [Главная](http://127.0.0.1:8081) | Форма заявки и проксирование через Nginx |
| API | [Health](http://127.0.0.1:8080/health) | Статус 200, пустое тело |
| Метрики | [/metrics](http://127.0.0.1:8080/metrics) | Счётчики по кодам ответа и гистограмма времени |
| Prometheus | [Targets](http://127.0.0.1:9090/targets) | Обе цели в состоянии UP |
| Grafana | [Дашборд API](http://127.0.0.1:3000/d/leads/api) | Открывается без пароля в режиме просмотра |

Повторный запуск — `docker compose up -d`. Если установлен отдельный совместимый клиент Compose v2, эквивалентная команда — `docker-compose up -d`. Для остановки выполните `docker compose down`. Данные сохраняются в томах. После изменения исходников повторите сборку с `--build`.

## Проверка API

Команды для Bash. В PowerShell используйте `curl.exe` вместо `curl`.

~~~sh
curl -i http://127.0.0.1:8080/health
curl -i -H 'Content-Type: application/json' -d '{"name":"Anna","phone":"+70000000000","consent":true}' http://127.0.0.1:8080/api/leads
curl -i -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:8080/api/leads
~~~

| Запрос | Ожидаемый результат |
|---|---|
| GET /health или /api/health | 200 при доступной БД, 503 при сбое |
| POST /api/leads с корректными данными | 201, в JSON поля `status: "success"`, `data.id` и `data.status: "new"` |
| POST /api/leads без согласия | 400, статус `error` и описание причины |
| GET /api/leads без авторизации | 401, список заявок закрыт |

Для демонстрации публичного API учётная запись CRM не нужна. База при первом запуске пустая. В тестах используйте вымышленные контакты.

## Архитектура

~~~mermaid
flowchart LR
  A[Браузер] --> B[Nginx и React]
  B -->|/api| C[Go API]
  C --> D[(PostgreSQL)]
  E[Prometheus] -->|/health и /metrics| C
  F[Grafana] --> E
~~~

В учебной версии добавлены автоматические миграции недостающих таблиц и полей, маршрут `/health` с проверкой БД, метрики, тесты обработчиков, CI, отдельное окружение Docker Compose и дашборд. Внешние ключи для демонстрации не нужны.

Порты хоста меняются через `WEB_PORT`, `API_PORT`, `PROM_PORT` и `GRAFANA_PORT`. Переменные можно задать в окружении или в локальном .env в корне. При смене портов передайте те же значения скрипту нагрузки через окружение. Ключ JWT по умолчанию создаётся в памяти при старте API, поэтому после перезапуска потребуется повторный вход. Для постоянных сессий задайте локально `JWT_SECRET` длиной от 32 байт. База не публикует порт на хосте.

## Сборка и проверки

[GitHub Actions](.github/workflows/ci.yml) запускается при push в main и `devops/**`, при pull request в main и вручную. Go и frontend проверяются параллельно. Если сборка, статический анализ или тесты завершаются с ошибкой, интеграционный этап не запускается.

Для проверки без Docker нужны Go 1.25 и Node.js 22 с npm. Выполняйте из корня проекта.

~~~sh
cd backend
go mod verify
go vet ./...
go test -race -count=1 ./...
go build -trimpath -o bin/leads ./cmd/app
cd ../frontend
npm ci
npm run build
~~~

Для `-race` нужен C-компилятор и включённый CGO. На машине без него используйте `go test ./...`. В CI проверка гонок включена.

## Образы и артефакты

В [Actions](https://github.com/yyek0/devops-project/actions/workflows/ci.yml) откройте успешный запуск по push. В Artifacts доступны бинарник для Linux amd64, архив образов и результаты проверки. Суффикс — SHA коммита. CI сохраняет оба образа, удаляет теги с машины сборки, загружает архив и запускает проверку с `--no-build`.

Чтобы воспроизвести это локально в Bash, запустите команды из корня чистого checkout.

~~~sh
export VERSION=$(git rev-parse HEAD)
docker compose build
docker image ls --filter "reference=leads-*:$VERSION"
docker save -o images.tar "leads-api:$VERSION" "leads-web:$VERSION"
docker load -i images.tar
docker compose up -d --no-build --wait
~~~

Если архив скачан из Actions, распакуйте ZIP, подставьте SHA соответствующей сборки в `VERSION` и выполните `docker load -i images.tar.gz` перед запуском. Архив образов в CI хранится 7 дней. Локальную сборку можно повторить по коммиту.

## Мониторинг и нагрузка

Prometheus раз в 5 секунд проверяет доступность БД через /health и отдельно читает /metrics. В Grafana откройте интервал «Последние 5 минут». Для графиков скорости и p95 нужны несколько опросов. Счётчики включают служебные проверки доступности, но исключают сам сбор /metrics.

~~~sh
python3 tests/load.py
~~~

Нужен Python 3.10+ без сторонних пакетов. В Windows можно использовать `py -3 tests/load.py`. Сценарий обращается к локальному API, проверяет коды ответов и создаёт 121 тестовую заявку за запуск. Результат сохраняется в `results/load.md`. В отчёте приведён отдельный зафиксированный прогон.

Для демонстрации отказа выполните `docker compose stop db` и проверьте /health. После ответа 503 и снижения доступности на графике выполните `docker compose start db`. Дождитесь 200. Не останавливайте БД во время замера.

## Если что-то пошло не так

| Симптом | Проверка |
|---|---|
| Порт занят | Измените соответствующий порт хоста и повторите запуск |
| API не готов | Проверьте `docker compose ps -a` и `docker compose logs init db app` |
| Пустые панели | Проверьте обе цели в Prometheus, создайте несколько заявок, подождите 30 секунд |
| Образ не найден | Сверьте VERSION с тегом в архиве или пересоберите через `docker compose up -d --build` |
