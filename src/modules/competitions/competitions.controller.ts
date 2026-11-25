import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { Response } from 'express';
import { COMPETITION_KINDS, ENTRY_STATUSES } from '../../database/entities';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { seesMoney } from '../../common/money-visibility';
import { CompetitionsService } from './competitions.service';

export class CompetitionDto {
  @ApiProperty({ example: 'Mina Cup 2027' }) @IsString() @MinLength(2) @MaxLength(120) name: string;
  @ApiProperty({ enum: COMPETITION_KINDS }) @IsIn([...COMPETITION_KINDS]) kind: (typeof COMPETITION_KINDS)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() seasonId?: string;
  @ApiPropertyOptional({ example: '2027-03-25' }) @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional({ example: 'Dubai Sports City' }) @IsOptional() @IsString() @MaxLength(160) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @ApiPropertyOptional({ description: 'Fee per player incl. VAT (AED)' }) @IsOptional() @ValidateIf((o) => o.feeAmount !== null) @IsNumber() @Min(0) @Max(100000) feeAmount?: number | null;
}
export class UpdateCompetitionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @ApiPropertyOptional({ enum: COMPETITION_KINDS }) @IsOptional() @IsIn([...COMPETITION_KINDS]) kind?: (typeof COMPETITION_KINDS)[number];
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.startDate !== null && o.startDate !== '') @IsDateString() startDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.endDate !== null && o.endDate !== '') @IsDateString() endDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.location !== null) @IsString() @MaxLength(160) location?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.notes !== null) @IsString() @MaxLength(2000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.feeAmount !== null) @IsNumber() @Min(0) @Max(100000) feeAmount?: number | null;
  @ApiPropertyOptional({ enum: ['PLANNED', 'DONE'] }) @IsOptional() @IsIn(['PLANNED', 'DONE']) status?: 'PLANNED' | 'DONE';
}
export class CompetitionQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() seasonId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['PLANNED', 'DONE', 'CANCELLED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn([...COMPETITION_KINDS]) kind?: string;
}
export class CancelCompetitionDto { @ApiProperty() @IsString() @MinLength(3) @MaxLength(250) reason: string }
export class SquadDto {
  @ApiProperty({ example: 'U12 A' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
  @ApiPropertyOptional({ example: 'U12' }) @IsOptional() @IsString() @MaxLength(40) category?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.coachId !== null) @IsUUID() coachId?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.maxPlayers !== null) @Type(() => Number) @IsInt() @Min(1) @Max(60) maxPlayers?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class UpdateSquadDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.category !== null) @IsString() @MaxLength(40) category?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.coachId !== null) @IsUUID() coachId?: string | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.maxPlayers !== null) @Type(() => Number) @IsInt() @Min(1) @Max(60) maxPlayers?: number | null;
  @ApiPropertyOptional() @IsOptional() @ValidateIf((o) => o.notes !== null) @IsString() @MaxLength(1000) notes?: string | null;
}
export class AddPlayersDto {
  @ApiProperty() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @IsUUID('all', { each: true }) playerIds: string[];
  @ApiPropertyOptional({ enum: ENTRY_STATUSES }) @IsOptional() @IsIn([...ENTRY_STATUSES]) status?: (typeof ENTRY_STATUSES)[number];
}
export class UpdateEntryDto {
  @ApiPropertyOptional({ enum: ENTRY_STATUSES }) @IsOptional() @IsIn([...ENTRY_STATUSES]) status?: (typeof ENTRY_STATUSES)[number];
  @ApiPropertyOptional({ example: 'GK · #1' }) @IsOptional() @ValidateIf((o) => o.note !== null) @IsString() @MaxLength(40) note?: string | null;
  @ApiPropertyOptional({ description: 'Move to another squad of the same competition' }) @IsOptional() @IsUUID() squadId?: string;
}
export class CandidateQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() ageGroupId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() teamId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['MALE', 'FEMALE']) gender?: string;
}

@ApiTags('Competitions')
@Controller()
export class CompetitionsController {
  constructor(private readonly svc: CompetitionsService) {}

  @Get('competitions') @RequirePermissions('competition.view')
  @ApiOperation({ summary: 'Competitions and trips: Mina Cup, Abu Dhabi Cup, Ramadan Cup, international' })
  list(@Query() q: CompetitionQueryDto) { return this.svc.list(q); }

  @Post('competitions') @RequirePermissions('competition.manage') @Audit('competition.create', 'competition')
  create(@Body() dto: CompetitionDto, @CurrentUser() u: AuthUser) { return this.svc.create(dto, u?.id).then((c) => this.strip(c, u)); }

  @Get('competitions/:id') @RequirePermissions('competition.view')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.svc.get(id, seesMoney(u)); }

  @Patch('competitions/:id') @RequirePermissions('competition.manage') @Audit('competition.edit', 'competition')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCompetitionDto, @CurrentUser() u: AuthUser) {
    // The fee is office work: a coach's change to it is ignored.
    if (!seesMoney(u)) delete (dto as any).feeAmount;
    return this.strip(await this.svc.update(id, dto), u);
  }

  @Post('competitions/:id/cancel') @RequirePermissions('competition.manage') @Audit('competition.cancel', 'competition') @HttpCode(200)
  async cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelCompetitionDto, @CurrentUser() u: AuthUser) { return this.strip(await this.svc.cancel(id, dto.reason), u); }

  @Post('competitions/:id/restore') @RequirePermissions('competition.manage') @Audit('competition.restore', 'competition') @HttpCode(200)
  async restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.strip(await this.svc.restore(id), u); }

  @Delete('competitions/:id') @RequirePermissions('competition.manage') @Audit('competition.delete', 'competition')
  @ApiOperation({ summary: 'Remove a competition: an empty one at once, otherwise once cancelled and with no fee invoice still standing' })
  remove(@Param('id', ParseUUIDPipe) id: string) { return this.svc.remove(id); }

  @Post('competitions/:id/squads') @RequirePermissions('competition.manage') @Audit('competition.squad_add', 'competition')
  addSquad(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SquadDto) { return this.svc.addSquad(id, dto); }

  @Patch('competition-squads/:id') @RequirePermissions('competition.manage') @Audit('competition.squad_edit', 'competition_squad')
  updateSquad(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSquadDto) { return this.svc.updateSquad(id, dto); }

  @Delete('competition-squads/:id') @RequirePermissions('competition.manage') @Audit('competition.squad_delete', 'competition_squad')
  removeSquad(@Param('id', ParseUUIDPipe) id: string) { return this.svc.removeSquad(id); }

  @Get('competitions/:id/candidates') @RequirePermissions('competition.view', 'player.view')
  @ApiOperation({ summary: 'Players to pick from — any age group or team' })
  candidates(@Param('id', ParseUUIDPipe) id: string, @Query() q: CandidateQueryDto) { return this.svc.candidates(id, q); }

  @Post('competition-squads/:id/players') @RequirePermissions('competition.manage') @Audit('competition.players_add', 'competition_squad')
  addPlayers(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddPlayersDto, @CurrentUser() u: AuthUser) { return this.svc.addPlayers(id, dto, u?.id); }

  @Patch('competition-entries/:id') @RequirePermissions('competition.manage') @Audit('competition.entry_edit', 'competition_entry')
  updateEntry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEntryDto) { return this.svc.updateEntry(id, dto); }

  @Delete('competition-entries/:id') @RequirePermissions('competition.manage') @Audit('competition.entry_remove', 'competition_entry')
  removeEntry(@Param('id', ParseUUIDPipe) id: string) { return this.svc.removeEntry(id); }

  @Post('competitions/:id/invoice') @RequirePermissions('competition.manage', 'invoice.create') @Audit('competition.invoice', 'competition') @HttpCode(200)
  @ApiOperation({ summary: 'Invoice the fee to every confirmed player not invoiced yet (one invoice per child)' })
  invoice(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.svc.invoiceConfirmed(id, u?.id); }

  @Post('competition-entries/:id/invoice') @RequirePermissions('competition.manage', 'invoice.create') @Audit('competition.invoice_one', 'competition_entry') @HttpCode(200)
  @ApiOperation({ summary: 'Invoice the fee to one confirmed player (e.g. a late joiner)' })
  invoiceOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.svc.invoiceOne(id, u?.id); }

  @Get('players/:id/competitions') @RequirePermissions('competition.view')
  @ApiOperation({ summary: "A child's competitions (player page)" })
  forPlayer(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.svc.forPlayer(id, seesMoney(u)); }

  @Get('competitions/:id/export.csv') @RequirePermissions('competition.view') @Audit('competition.export', 'competition')
  @ApiOperation({ summary: 'Squad lists for the organisers (Excel): name, date of birth, age group, status' })
  async exportCsv(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const f = await this.svc.csv(id);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${f.fileName}"`);
    res.send(f.body);
  }

  private strip(c: any, u: AuthUser) { if (!seesMoney(u)) { delete c.feeAmount; delete c.toInvoice; } return c; }
}
