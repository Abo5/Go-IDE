import {ActionManifest} from '../core/types';
import {AppPermission} from './permissions';

/**
 * Maps an action manifest to the runtime permission it needs (Android-
 * only — iOS handles permissions via Info.plist + on-demand system
 * dialogs and doesn't need a separate ask). Returns `null` when no
 * runtime grant is required.
 *
 * The mapping is conservative: anything that *might* read images asks
 * for `images`. Keep this in lockstep with the manifest schema —
 * adding a new action is an opportunity to update this table.
 */
export function permissionForAction(manifest: ActionManifest): AppPermission | null {
  // Any input that's an image needs the media-images permission on
  // Android 13+. Pure file URIs from the share sheet bypass this
  // because the share grants per-file URI permission anyway.
  for (const input of manifest.inputs) {
    if (typeof input.type === 'string' && input.type.startsWith('image')) {
      return 'images';
    }
  }
  return null;
}
