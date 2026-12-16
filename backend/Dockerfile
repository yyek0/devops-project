FROM golang:1.25-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -o /leads ./cmd/app

FROM alpine:3.22
WORKDIR /app
COPY --from=build /leads ./leads
COPY migrations ./migrations
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["./leads"]
