FROM golang:1.22-alpine AS build
WORKDIR /src
# Bring in shared types via the workspace layout.
COPY shared /shared
COPY module-resolver /module-resolver
WORKDIR /module-resolver
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/module-resolver .

FROM alpine:3.23
RUN apk add --no-cache ca-certificates
COPY --from=build /out/module-resolver /usr/local/bin/module-resolver
EXPOSE 8080
ENV PORT=8080
ENTRYPOINT ["/usr/local/bin/module-resolver"]
