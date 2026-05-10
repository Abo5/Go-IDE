import {createSlice, PayloadAction} from '@reduxjs/toolkit';

interface TerminalState {
  output: string[];
  currentInput: string;
  history: string[];
  historyIndex: number;
}

const initialState: TerminalState = {
  output: [],
  currentInput: '',
  history: [],
  historyIndex: -1,
};

const terminalSlice = createSlice({
  name: 'terminal',
  initialState,
  reducers: {
    addOutput: (state, action: PayloadAction<string>) => {
      state.output.push(action.payload);
    },
    clearOutput: (state) => {
      state.output = [];
    },
    updateInput: (state, action: PayloadAction<string>) => {
      state.currentInput = action.payload;
    },
    addToHistory: (state, action: PayloadAction<string>) => {
      state.history.push(action.payload);
      state.historyIndex = state.history.length;
    },
  },
});

export const {addOutput, clearOutput, updateInput, addToHistory} = terminalSlice.actions;
export default terminalSlice.reducer;
