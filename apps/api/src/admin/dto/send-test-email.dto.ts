import { Locale, type Locale as LocaleCode } from "@loomkeep/shared/catalog";
import { IsEmail, IsIn, IsObject, IsOptional } from "class-validator";

export class SendTestEmailDto {
  @IsEmail()
  to!: string;

  @IsIn(Locale)
  locale!: LocaleCode;

  /** Overrides for the template's editable sample fields, by field key. */
  @IsOptional()
  @IsObject()
  values?: Record<string, string>;
}
