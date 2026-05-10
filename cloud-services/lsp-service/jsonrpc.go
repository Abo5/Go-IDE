// Minimal JSON-RPC 2.0 framing used by the LSP server. Notes:
//   - Requests have an "id"; notifications don't.
//   - Errors use {jsonrpc, id, error: {code, message}}.
//   - Responses use {jsonrpc, id, result}.
package main

import "encoding/json"

type rpcMessage struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      *json.Number    `json:"id,omitempty"`
	Method  string          `json:"method,omitempty"`
	Params  json.RawMessage `json:"params,omitempty"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *rpcError       `json:"error,omitempty"`
}

type rpcError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func newResponse(id *json.Number, result any) ([]byte, error) {
	r, err := json.Marshal(result)
	if err != nil {
		return nil, err
	}
	return json.Marshal(rpcMessage{
		JSONRPC: "2.0",
		ID:      id,
		Result:  r,
	})
}

func newErrorResponse(id *json.Number, code int, message string) ([]byte, error) {
	return json.Marshal(rpcMessage{
		JSONRPC: "2.0",
		ID:      id,
		Error:   &rpcError{Code: code, Message: message},
	})
}

func newNotification(method string, params any) ([]byte, error) {
	p, err := json.Marshal(params)
	if err != nil {
		return nil, err
	}
	return json.Marshal(rpcMessage{
		JSONRPC: "2.0",
		Method:  method,
		Params:  p,
	})
}
