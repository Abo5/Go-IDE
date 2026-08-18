import React, {forwardRef, useImperativeHandle, useRef, useCallback} from 'react';
import {StyleSheet, View} from 'react-native';
import {WebView, WebViewMessageEvent} from 'react-native-webview';
import {colors} from '../theme';

// react-native-webview's class-component JSX signature degrades to a
// `never`-props overload under React 18's @types, so plain `<WebView .../>`
// fails to type-check even though it runs fine. Alias it to a permissive
// component type — runtime behaviour is unchanged.
const WebViewAny = WebView as unknown as React.ComponentType<
  React.ComponentProps<typeof WebView> & {ref?: React.Ref<WebView>}
>;

export interface EditorHandle {
  setValue(text: string): void;
  setLanguage(lang: string): void;
  format(): void;
  focus(): void;
  find(): void;
  setFontSize(size: number): void;
  selectAll(): void;
  copy(): void;
  cut(): void;
  /** Insert text at the cursor / over the selection (used for paste). */
  paste(text: string): void;
}

interface Props {
  onChange?: (value: string) => void;
  onReady?: () => void;
  onCursor?: (line: number, column: number) => void;
}

const MONACO_URI = 'file:///android_asset/monaco/index.html';

const Editor = forwardRef<EditorHandle, Props>(({onChange, onReady, onCursor}, ref) => {
  const webRef = useRef<WebView>(null);

  const post = useCallback((msg: object) => {
    const payload = JSON.stringify(msg);
    webRef.current?.injectJavaScript(
      `window.__rnbridge && window.__rnbridge(${JSON.stringify(payload)}); true;`,
    );
  }, []);

  useImperativeHandle(ref, () => ({
    setValue: (text: string) => post({cmd: 'setValue', value: text}),
    setLanguage: (lang: string) => post({cmd: 'setLanguage', language: lang}),
    format: () => post({cmd: 'format'}),
    focus: () => post({cmd: 'focus'}),
    find: () => post({cmd: 'find'}),
    setFontSize: (size: number) => post({cmd: 'setFontSize', size}),
    selectAll: () => post({cmd: 'selectAll'}),
    copy: () => post({cmd: 'copy'}),
    cut: () => post({cmd: 'cut'}),
    paste: (text: string) => post({cmd: 'paste', text}),
  }));

  const handleMessage = useCallback(
    (e: WebViewMessageEvent) => {
      try {
        const msg = JSON.parse(e.nativeEvent.data);
        switch (msg.type) {
          case 'ready':
            onReady?.();
            break;
          case 'change':
            onChange?.(msg.value);
            break;
          case 'cursor':
            onCursor?.(msg.line, msg.column);
            break;
        }
      } catch {
        // ignore malformed messages
      }
    },
    [onChange, onReady, onCursor],
  );

  return (
    <View style={styles.container}>
      <WebViewAny
        ref={webRef}
        source={{uri: MONACO_URI}}
        originWhitelist={['*']}
        allowFileAccess
        allowFileAccessFromFileURLs
        allowUniversalAccessFromFileURLs
        javaScriptEnabled
        domStorageEnabled
        onMessage={handleMessage}
        style={styles.webview}
        androidLayerType="hardware"
        overScrollMode="never"
        setBuiltInZoomControls={false}
        keyboardDisplayRequiresUserAction={false}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.bg},
  webview: {flex: 1, backgroundColor: colors.bg},
});

export default Editor;
