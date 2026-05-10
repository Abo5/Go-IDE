import {createSlice, PayloadAction} from '@reduxjs/toolkit';

interface EditorState {
  currentFile: string | null;
  content: string;
  unsavedChanges: boolean;
}

const initialState: EditorState = {
  currentFile: null,
  content: '',
  unsavedChanges: false,
};

const editorSlice = createSlice({
  name: 'editor',
  initialState,
  reducers: {
    openFile: (state, action: PayloadAction<{path: string; content: string}>) => {
      state.currentFile = action.payload.path;
      state.content = action.payload.content;
      state.unsavedChanges = false;
    },
    updateContent: (state, action: PayloadAction<string>) => {
      state.content = action.payload;
      state.unsavedChanges = true;
    },
    saveFile: (state) => {
      state.unsavedChanges = false;
    },
  },
});

export const {openFile, updateContent, saveFile} = editorSlice.actions;
export default editorSlice.reducer;
