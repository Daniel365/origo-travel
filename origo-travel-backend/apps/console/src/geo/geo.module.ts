import { Module } from '@nestjs/common';
import { CodeGovernanceController } from './codeGovernance.controller';
import { GeoCitiesController } from './geoCities.controller';
import { GeoCountriesController } from './geoCountries.controller';
import { RegionMappingsController } from './regionMappings.controller';

@Module({
  controllers: [GeoCountriesController, GeoCitiesController, RegionMappingsController, CodeGovernanceController],
})
export class ConsoleGeoModule {}
