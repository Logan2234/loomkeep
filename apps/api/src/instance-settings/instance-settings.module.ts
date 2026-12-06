import { Global, Module } from "@nestjs/common";
import { InstanceAnnouncementService } from "./instance-announcement.service";
import { InstanceSettingsService } from "./instance-settings.service";

// Global: the settings gate features across every module.
@Global()
@Module({
  providers: [InstanceSettingsService, InstanceAnnouncementService],
  exports: [InstanceSettingsService, InstanceAnnouncementService],
})
export class InstanceSettingsModule {}
