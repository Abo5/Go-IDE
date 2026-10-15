FROM golang:1.26-alpine AS build
WORKDIR /src
COPY shared /shared
COPY lsp-service /lsp-service
WORKDIR /lsp-service
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/lsp-service .

# Runtime image keeps the Go SDK (unlike the other services' bare-alpine
# images) because the LSP type checker resolves imports with go/types' SOURCE
# importer, which reads the standard library from $GOROOT/src at runtime. A
# stripped alpine image has no GOROOT/src, so every `import "fmt"` would fail
# to resolve. golang:1.22-alpine ships GOROOT/src and sets GOROOT/PATH for us.
FROM golang:1.22-alpine
RUN apk add --no-cache ca-certificates
COPY --from=build /out/lsp-service /usr/local/bin/lsp-service
EXPOSE 8082
ENV PORT=8082
ENTRYPOINT ["/usr/local/bin/lsp-service"]
