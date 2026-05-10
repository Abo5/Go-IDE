import {
  ActionContext,
  ActionHandler,
  ActionInputs,
  ActionManifest,
  ActionOutputs,
  ActionParams,
  FilePointer,
} from '../types';

/**
 * Stub handlers used until the native iOS bridge is wired. They are
 * transparent: they log inputs and produce plausibly-shaped outputs so the
 * UI can be exercised end-to-end on Linux/CI. Real implementations live in
 * Swift and are invoked via a TurboModule.
 */

function stagedPointer(name: string, mime: string): FilePointer {
  return {
    id: `stub_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    path: `stub://staged/${name}`,
    mime,
    sizeBytes: 0,
    displayName: name,
    stagedAt: Date.now(),
  };
}

class StubImageToPDFHandler implements ActionHandler {
  readonly handlerID = 'native.imageToPDF';
  async run(
    _m: ActionManifest,
    inputs: ActionInputs,
    _params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    const images = Array.isArray(inputs.images) ? inputs.images : [inputs.images].filter(Boolean);
    ctx.logger.info('stub imageToPDF', {count: images.length});
    return {pdf: stagedPointer('output.pdf', 'application/pdf')};
  }
}

class StubOCRHandler implements ActionHandler {
  readonly handlerID = 'native.ocr';
  async run(
    _m: ActionManifest,
    inputs: ActionInputs,
    _params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    ctx.logger.info('stub ocr', {sourceProvided: 'source' in inputs});
    return {text: '[stub OCR result — wire native.ocr to Vision]'};
  }
}

class StubSaveToWorkspaceHandler implements ActionHandler {
  readonly handlerID = 'native.saveToWorkspace';
  async run(
    _m: ActionManifest,
    inputs: ActionInputs,
    _params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    const file = (inputs.file as FilePointer | undefined) ?? null;
    ctx.logger.info('stub saveToWorkspace', {file: file?.displayName ?? null});
    return {
      savedFile:
        file ??
        stagedPointer('saved.bin', 'application/octet-stream'),
    };
  }
}

class StubCloudBuildHandler implements ActionHandler {
  readonly handlerID = 'cloud.buildGo';
  async run(
    _m: ActionManifest,
    _inputs: ActionInputs,
    _params: ActionParams,
    ctx: ActionContext,
  ): Promise<ActionOutputs> {
    ctx.logger.warn(
      'stub cloud.buildGo invoked — wire CloudBuildHandler at bootstrap',
    );
    return {
      stdout:
        '[stub] cloud build is not configured.\n' +
        'See src/core/handlers/cloudBuildHandler.ts.',
    };
  }
}

export const STUB_HANDLERS: readonly ActionHandler[] = [
  new StubImageToPDFHandler(),
  new StubOCRHandler(),
  new StubSaveToWorkspaceHandler(),
  new StubCloudBuildHandler(),
];
