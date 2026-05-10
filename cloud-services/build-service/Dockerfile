FROM golang:1.26-alpine AS build
WORKDIR /src
COPY shared /shared
COPY build-service /build-service
WORKDIR /build-service
RUN go mod download
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/build-service .

FROM alpine:3.20
RUN apk add --no-cache ca-certificates
COPY --from=build /out/build-service /usr/local/bin/build-service
EXPOSE 8081
ENV PORT=8081
ENTRYPOINT ["/usr/local/bin/build-service"]
