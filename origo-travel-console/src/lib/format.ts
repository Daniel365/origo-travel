export class Formatter {
  private static readonly dateTime = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  private static readonly number = new Intl.NumberFormat("zh-CN");

  static dateTimeText({ value }: { value: string | null | undefined }): string {
    if (!value) {
      return "";
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return Formatter.dateTime.format(date);
  }

  static numberText({ value }: { value: number | null | undefined }): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return "";
    }
    return Formatter.number.format(value);
  }
}
