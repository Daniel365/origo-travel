import { tEnum } from "@/i18n";
import { enumValues, type EnumName } from "@/types/enums";

export interface Option {
  value: string;
  label: string;
}

export class EnumOptions {
  static of({ name }: { name: EnumName }): Option[] {
    return enumValues[name].map((value) => ({ value, label: tEnum({ name, value }) }));
  }

  static pick<V extends string>({ list, value }: { list: readonly V[]; value: string }): V | null {
    for (const item of list) {
      if (item === value) {
        return item;
      }
    }
    return null;
  }
}

export const pageSizeDefault = 20;

export const months: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
