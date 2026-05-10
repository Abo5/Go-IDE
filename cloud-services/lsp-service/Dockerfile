FROM golang:1.26-alpine AS build
WORKDIR /src
COPY shared /shared
COPY lsp-service /lsp-service
WORKDIR /lsp-service
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/lsp-service .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates
COPY --from=build /out/lsp-service /usr/local/bin/lsp-service
EXPOSE 8082
ENV PORT=8082
ENTRYPOINT ["/usr/local/bin/lsp-service"]
