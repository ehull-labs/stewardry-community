import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { pick } from 'lodash';
import { SettingsStore } from '../SettingsStore';
import {
  IOptionDTO,
  ISettingsDTO,
  ISettingsSavingPayload,
  SETTINGS_PROVIDER,
} from '../Settings.types';
import { ServiceError } from '@/modules/Items/ServiceError';
import { events } from '@/common/events/events';

/** A setting's config: its type, and optionally how it is stored and checked. */
interface SettingConfig {
  type: string;
  normalise?: (value: unknown) => string;
  validate?: (value: string) => boolean;
}

@Injectable()
export class SaveSettingsService {
  constructor(
    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,

    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Saves the given settings.
   * @param {ISettingsDTO} settingsDTO
   */
  public async saveSettings(settingsDTO: ISettingsDTO) {
    const settingsStore = await this.settingsStore();
    const notDefinedOptions = await this.validateNotDefinedSettings(
      settingsDTO.options,
    );
    const errorReasons: { type: string; code: number; keys: any[] }[] = [];
    if (notDefinedOptions.length) {
      errorReasons.push({
        type: 'OPTIONS.KEY.NOT.DEFINED',
        code: 200,
        keys: notDefinedOptions.map((o) => ({ ...pick(o, ['key', 'group']) })),
      });
    }
    if (errorReasons.length) {
      throw new Error(JSON.stringify(errorReasons));
    }
    const options = settingsDTO.options.map((option) =>
      this.normaliseOption(settingsStore, option),
    );
    const invalidOptions = options.filter(
      (option) => !this.isValidOption(settingsStore, option),
    );
    if (invalidOptions.length) {
      throw new ServiceError(
        'SETTING_VALUE_INVALID',
        `Invalid value for ${invalidOptions.map((o) => `${o.group}.${o.key}`).join(', ')}`,
        { keys: invalidOptions.map((o) => pick(o, ['key', 'group'])) },
      );
    }
    // Triggers `onSettingsSaving` event, before the options are applied.
    await this.eventEmitter.emitAsync(events.settings.onSaving, {
      options,
      settingsStore,
    } as ISettingsSavingPayload);

    options.forEach((option: IOptionDTO) => {
      settingsStore.set({ ...option });
    });
    await settingsStore.save();
  }

  private configOf(store: SettingsStore, option: IOptionDTO): SettingConfig {
    return store.config.getMetaConfig(option.key, option.group);
  }

  /** The option with its value as stored, for a setting that normalises. */
  private normaliseOption(store: SettingsStore, option: IOptionDTO) {
    const config = this.configOf(store, option);
    return config?.normalise
      ? { ...option, value: config.normalise(option.value) }
      : option;
  }

  /** Whether the option's value passes its setting's check, if it has one. */
  private isValidOption(store: SettingsStore, option: IOptionDTO): boolean {
    const config = this.configOf(store, option);
    return config?.validate
      ? config.validate(String(option.value ?? ''))
      : true;
  }

  /**
   * Validates the given options is defined or either not.
   * @param {Array} options
   * @return {Boolean}
   */
  private async validateNotDefinedSettings(options) {
    const notDefined = [];
    const settingStore = await this.settingsStore();

    options.forEach((option) => {
      const setting = settingStore.config.getMetaConfig(
        option.key,
        option.group,
      );
      if (!setting) {
        notDefined.push(option);
      }
    });
    return notDefined;
  }
}
