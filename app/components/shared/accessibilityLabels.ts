import type {TFunction, TOptions} from 'i18next';
import en from '../../instances/bebbo/assets/locale/en';

// Keep labels readable while translations are awaiting approval. Locale/CMS
// values take precedence once the corresponding bundled keys are added.
export function accessibilityLabel(t: TFunction, key: keyof typeof en.translation, options: TOptions = {}): string {
  return t(key, {...options, defaultValue: en.translation[key]}) as string;
}
