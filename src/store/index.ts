import {configureStore} from '@reduxjs/toolkit';
import editorReducer from './slices/editorSlice';
import terminalReducer from './slices/terminalSlice';

export const store = configureStore({
  reducer: {
    editor: editorReducer,
    terminal: terminalReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
