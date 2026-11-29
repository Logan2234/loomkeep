import type {
  QuotaWindow,
  ServiceArea,
  ServiceProbeFailure,
  ServiceStatusDto,
  ServiceStatusResponseDto,
} from "@loomkeep/shared/contracts";

export class ServiceStatusLimitResponseDto {
  max!: number;
  window!: QuotaWindow;
}

export class ServiceStatusItemResponseDto implements ServiceStatusDto {
  key!: string;
  label!: string;
  area!: ServiceArea;
  required!: boolean;
  configured!: boolean;
  reachable!: boolean | null;
  detail?: string;
  failure?: ServiceProbeFailure;
  latencyMs?: number;
  keyUrl?: string;
  today?: number;
  thisMonth?: number;
  limit?: ServiceStatusLimitResponseDto;
  percentUsed?: number;
  comingSoon?: boolean;
}

export class ServiceStatusListResponseDto implements ServiceStatusResponseDto {
  services!: ServiceStatusItemResponseDto[];
  checkedAt!: string;
}
