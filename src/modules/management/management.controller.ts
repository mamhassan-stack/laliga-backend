import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, ValidateNested, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import type { Response } from 'express';
import {
  DECISION_KINDS, PAYABLE_STATUSES, PLAYBOOK_SECTIONS, SUPPLIER_GROUPS, TASK_URGENCIES, TermPackage,
} from '../../database/entities';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { boolParam, numParam } from '../../common/query-params';
import { ManagementWorkService } from './work.service';
import { ManagementPayablesService } from './payables.service';
import { ManagementPlaybookService } from './playbook.service';
import { ManagementTodayService } from './today.service';
import { ManagementPlannerService } from './planner.service';

const REPEAT = ['WEEKLY', 'MONTHLY', 'TERMLY', 'YEARLY'];
const nullable = (k: string) => ValidateIf((o) => o[k] !== null);

// ------------------------------------------------------------------- DTOs
export class TaskDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title: string;
  @ApiPropertyOptional() @IsOptional() @nullable('detail') @IsString() @MaxLength(4000) detail?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('ownerId') @IsUUID() ownerId?: string | null;
  @ApiPropertyOptional({ description: 'Owner by name when not a staff user (Accounts, the coaches)' }) @IsOptional() @nullable('ownerName') @IsString() @MaxLength(80) ownerName?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('party') @IsString() @MaxLength(160) party?: string | null;
  @ApiPropertyOptional({ enum: TASK_URGENCIES }) @IsOptional() @IsIn([...TASK_URGENCIES]) urgency?: (typeof TASK_URGENCIES)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('dueDate') @IsDateString() dueDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('workstream') @IsString() @MaxLength(40) workstream?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
}
export class UpdateTaskDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @nullable('detail') @IsString() @MaxLength(4000) detail?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('ownerId') @IsUUID() ownerId?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('ownerName') @IsString() @MaxLength(80) ownerName?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('party') @IsString() @MaxLength(160) party?: string | null;
  @ApiPropertyOptional({ enum: TASK_URGENCIES }) @IsOptional() @IsIn([...TASK_URGENCIES]) urgency?: (typeof TASK_URGENCIES)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('dueDate') @IsDateString() dueDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('workstream') @IsString() @MaxLength(40) workstream?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
}
export class TaskQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) ownerId?: string;
  @ApiPropertyOptional({ enum: TASK_URGENCIES }) @IsOptional() @IsIn([...TASK_URGENCIES]) urgency?: string;
  @ApiPropertyOptional({ enum: ['OPEN', 'DONE', 'ALL'] }) @IsOptional() @IsIn(['OPEN', 'DONE', 'ALL']) status?: 'OPEN' | 'DONE' | 'ALL';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) workstream?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional({ enum: ['overdue', 'week'] }) @IsOptional() @IsIn(['overdue', 'week']) due?: 'overdue' | 'week';
}
export class DoneDto { @ApiProperty() @IsBoolean() done: boolean }

export class DecisionDto {
  @ApiProperty({ enum: DECISION_KINDS }) @IsIn([...DECISION_KINDS]) kind: (typeof DECISION_KINDS)[number];
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(2000) question: string;
  @ApiPropertyOptional() @IsOptional() @nullable('context') @IsString() @MaxLength(4000) context?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('withWho') @IsString() @MaxLength(120) withWho?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('workstream') @IsString() @MaxLength(40) workstream?: string | null;
}
export class UpdateDecisionDto {
  @ApiPropertyOptional({ enum: DECISION_KINDS }) @IsOptional() @IsIn([...DECISION_KINDS]) kind?: (typeof DECISION_KINDS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(2000) question?: string;
  @ApiPropertyOptional() @IsOptional() @nullable('context') @IsString() @MaxLength(4000) context?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('withWho') @IsString() @MaxLength(120) withWho?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('workstream') @IsString() @MaxLength(40) workstream?: string | null;
}
export class AnswerDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(4000) answer: string;
  @ApiPropertyOptional({ description: 'Make it a Playbook ruling (default: yes for kind RULING)' }) @IsOptional() @IsBoolean() toPlaybook?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) topic?: string;
}
export class DecisionQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'ANSWERED', 'ALL'] }) @IsOptional() @IsIn(['OPEN', 'ANSWERED', 'ALL']) status?: 'OPEN' | 'ANSWERED' | 'ALL';
  @ApiPropertyOptional({ enum: DECISION_KINDS }) @IsOptional() @IsIn([...DECISION_KINDS]) kind?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) workstream?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
}

export class ReminderDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) title: string;
  @ApiProperty() @IsDateString() startDate: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) concerns?: string;
  @ApiPropertyOptional({ enum: REPEAT }) @IsOptional() @IsIn(REPEAT) repeatRule?: string;
  @ApiPropertyOptional({ description: 'Show it under Today → Coming up' }) @IsOptional() @IsBoolean() important?: boolean;
  @ApiPropertyOptional({ enum: ['MANAGEMENT', 'SCHOOL'], description: 'A key date (default) or a school-calendar date' }) @IsOptional() @IsIn(['MANAGEMENT', 'SCHOOL']) kind?: 'MANAGEMENT' | 'SCHOOL';
}
export class UpdateReminderDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(160) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(1000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('concerns') @IsString() @MaxLength(120) concerns?: string | null;
  @ApiPropertyOptional({ enum: REPEAT }) @IsOptional() @nullable('repeatRule') @IsIn(REPEAT) repeatRule?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() important?: boolean;
}
export class RangeQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ enum: ['MANAGEMENT', 'SCHOOL'] }) @IsOptional() @IsIn(['MANAGEMENT', 'SCHOOL']) kind?: 'MANAGEMENT' | 'SCHOOL';
}

export class ContactDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) name: string;
  @ApiPropertyOptional() @IsOptional() @nullable('role') @IsString() @MaxLength(160) role?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('email') @IsString() @MaxLength(160) email?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('phone') @IsString() @MaxLength(40) phone?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(1000) notes?: string | null;
}
export class SupplierDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(160) name: string;
  @ApiPropertyOptional({ enum: SUPPLIER_GROUPS }) @IsOptional() @IsIn([...SUPPLIER_GROUPS]) group?: (typeof SUPPLIER_GROUPS)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('supplies') @IsString() @MaxLength(200) supplies?: string | null;
  @ApiPropertyOptional({ type: [ContactDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ContactDto) contacts?: ContactDto[];
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(4000) notes?: string | null;
}
export class UpdateSupplierDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(160) name?: string;
  @ApiPropertyOptional({ enum: SUPPLIER_GROUPS }) @IsOptional() @IsIn([...SUPPLIER_GROUPS]) group?: (typeof SUPPLIER_GROUPS)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('supplies') @IsString() @MaxLength(200) supplies?: string | null;
  @ApiPropertyOptional({ type: [ContactDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ContactDto) contacts?: ContactDto[];
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(4000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class SupplierQueryDto {
  @ApiPropertyOptional({ enum: SUPPLIER_GROUPS }) @IsOptional() @IsIn([...SUPPLIER_GROUPS]) group?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(boolParam) @IsBoolean() includeInactive?: boolean;
}

const EDITABLE_PAYABLE = PAYABLE_STATUSES.filter((s) => s !== 'APPROVED');
export class PayableDto {
  @ApiProperty() @IsUUID() supplierId: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(2000) what: string;
  @ApiPropertyOptional({ description: 'VAT included; empty while unknown' }) @IsOptional() @nullable('amount') @IsNumber() @Min(0) @Max(100_000_000) amount?: number | null;
  @ApiPropertyOptional() @IsOptional() @nullable('reference') @IsString() @MaxLength(160) reference?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('dueDate') @IsDateString() dueDate?: string | null;
  @ApiPropertyOptional({ enum: EDITABLE_PAYABLE }) @IsOptional() @IsIn(EDITABLE_PAYABLE) status?: (typeof PAYABLE_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('paidOn') @IsDateString() paidOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(4000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
}
export class UpdatePayableDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() supplierId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(2000) what?: string;
  @ApiPropertyOptional() @IsOptional() @nullable('amount') @IsNumber() @Min(0) @Max(100_000_000) amount?: number | null;
  @ApiPropertyOptional() @IsOptional() @nullable('reference') @IsString() @MaxLength(160) reference?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('dueDate') @IsDateString() dueDate?: string | null;
  @ApiPropertyOptional({ enum: PAYABLE_STATUSES }) @IsOptional() @IsIn([...PAYABLE_STATUSES]) status?: (typeof PAYABLE_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @nullable('paidOn') @IsDateString() paidOn?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('notes') @IsString() @MaxLength(4000) notes?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
}
export class PayableQueryDto {
  @ApiPropertyOptional({ description: 'A status, or OWED for everything still to pay' }) @IsOptional() @IsIn([...PAYABLE_STATUSES, 'OWED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supplierId?: string;
  @ApiPropertyOptional({ enum: ['overdue', 'next14'] }) @IsOptional() @IsIn(['overdue', 'next14']) due?: 'overdue' | 'next14';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}
export class DocumentDto {
  @ApiProperty({ example: 'Invoice 11960.pdf' }) @IsString() @MinLength(1) @MaxLength(200) name: string;
  @ApiProperty({ description: 'The PDF, base64 (up to 3 MB)' }) @IsString() @MaxLength(4_200_000) base64: string;
}


export class PlaybookDto {
  @ApiProperty({ enum: PLAYBOOK_SECTIONS }) @IsIn([...PLAYBOOK_SECTIONS]) section: (typeof PLAYBOOK_SECTIONS)[number];
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) topic: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(2000) question: string;
  @ApiPropertyOptional({ description: 'May hold live values: {{trainingNow}}, {{cutoffs}}, {{nextTerm}}, {{saving23}}, {{price:U10:2:T1}}, {{policy:P2}}' }) @IsOptional() @nullable('say') @IsString() @MaxLength(8000) say?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('know') @IsString() @MaxLength(8000) know?: string | null;
  @ApiPropertyOptional({ description: 'Role slugs; empty = everyone with playbook.view' }) @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) audience?: string[];
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('sourceDate') @IsDateString() sourceDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
}
export class UpdatePlaybookDto {
  @ApiPropertyOptional({ enum: PLAYBOOK_SECTIONS }) @IsOptional() @IsIn([...PLAYBOOK_SECTIONS]) section?: (typeof PLAYBOOK_SECTIONS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(80) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(2000) question?: string;
  @ApiPropertyOptional() @IsOptional() @nullable('say') @IsString() @MaxLength(8000) say?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('know') @IsString() @MaxLength(8000) know?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) audience?: string[];
  @ApiPropertyOptional() @IsOptional() @nullable('source') @IsString() @MaxLength(1000) source?: string | null;
  @ApiPropertyOptional() @IsOptional() @nullable('sourceDate') @IsDateString() sourceDate?: string | null;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class PlaybookQueryDto {
  @ApiPropertyOptional({ enum: PLAYBOOK_SECTIONS }) @IsOptional() @IsIn([...PLAYBOOK_SECTIONS]) section?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) topic?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(boolParam) @IsBoolean() includeInactive?: boolean;
}
export class LateJoinerQueryDto {
  @ApiPropertyOptional({ example: 'U10' }) @IsOptional() @IsString() @MaxLength(10) category?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(boolParam) @IsBoolean() girlsOnly?: boolean;
  @ApiProperty({ example: 2 }) @Transform(numParam) @IsInt() @Min(1) @Max(3) sessionsPerWeek: number;
  @ApiProperty({ enum: TermPackage }) @IsIn(Object.values(TermPackage)) package: TermPackage;
  @ApiProperty({ example: '2027-01-18' }) @IsDateString() startDate: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() teamId?: string;
}
export class InstalmentQueryDto {
  @ApiProperty() @Transform(numParam) @IsNumber() @Min(1) @Max(1_000_000) total: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(numParam) @IsInt() @Min(2) @Max(5) count?: number;
}

export class NewPlanDto { @ApiProperty({ example: '2027-28' }) @Matches(/^\d{4}-\d{2}$/) season: string }
export class SavePlanDto { @ApiProperty({ description: 'The whole plan, as the planner page holds it' }) @IsObject() data: Record<string, any> }
export class ApplyDto { @ApiProperty({ example: 'APPLY Season 11' }) @IsString() @MaxLength(80) confirm: string }

// ------------------------------------------------------------- controller
@ApiTags('Management hub')
@Controller('management')
export class ManagementController {
  constructor(
    private readonly work: ManagementWorkService,
    private readonly payables: ManagementPayablesService,
    private readonly playbook: ManagementPlaybookService,
    private readonly todaySvc: ManagementTodayService,
    private readonly planner: ManagementPlannerService,
  ) {}

  // Today
  @Get('today') @RequirePermissions('management.view')
  @ApiOperation({ summary: 'The manager\'s action list: each line links to the screen that owns it' })
  today(@CurrentUser() u: AuthUser) { return this.todaySvc.today(u); }

  // Tasks
  @Get('tasks') @RequirePermissions('management.view')
  @ApiOperation({ summary: 'Tasks (management sees all; others see the ones they own)' })
  tasks(@Query() q: TaskQueryDto, @CurrentUser() u: AuthUser) { return this.work.listTasks(q, u); }
  @Get('owners') @RequirePermissions('management.view')
  owners() { return this.work.owners(); }
  @Post('tasks') @RequirePermissions('management.view') @Audit('management.task_create', 'mgmt_task')
  createTask(@Body() dto: TaskDto, @CurrentUser() u: AuthUser) { return this.work.createTask(dto, u); }
  @Patch('tasks/:id') @RequirePermissions('management.view') @Audit('management.task_update', 'mgmt_task')
  updateTask(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTaskDto, @CurrentUser() u: AuthUser) { return this.work.updateTask(id, dto, u); }
  @Post('tasks/:id/done') @HttpCode(200) @RequirePermissions('management.view') @Audit('management.task_done', 'mgmt_task')
  taskDone(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DoneDto, @CurrentUser() u: AuthUser) { return this.work.setTaskDone(id, dto.done, u); }
  @Delete('tasks/:id') @RequirePermissions('management.edit') @Audit('management.task_delete', 'mgmt_task')
  removeTask(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.work.removeTask(id, u); }

  // Decisions
  @Get('decisions') @RequirePermissions('management.view')
  decisions(@Query() q: DecisionQueryDto) { return this.work.listDecisions(q); }
  @Post('decisions') @RequirePermissions('management.edit') @Audit('management.decision_create', 'mgmt_decision')
  createDecision(@Body() dto: DecisionDto, @CurrentUser() u: AuthUser) { return this.work.createDecision(dto, u); }
  @Patch('decisions/:id') @RequirePermissions('management.edit') @Audit('management.decision_update', 'mgmt_decision')
  updateDecision(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDecisionDto) { return this.work.updateDecision(id, dto); }
  @Post('decisions/:id/answer') @HttpCode(200) @RequirePermissions('management.edit') @Audit('management.decision_answer', 'mgmt_decision')
  @ApiOperation({ summary: 'Record the answer; an answered ruling becomes a Playbook entry' })
  answer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnswerDto, @CurrentUser() u: AuthUser) { return this.work.answerDecision(id, dto, u); }
  @Post('decisions/:id/reopen') @HttpCode(200) @RequirePermissions('management.edit') @Audit('management.decision_reopen', 'mgmt_decision')
  reopen(@Param('id', ParseUUIDPipe) id: string) { return this.work.reopenDecision(id); }

  // Reminders (academy_events of kind MANAGEMENT)
  @Get('reminders') @RequirePermissions('management.view')
  reminders(@Query() q: RangeQueryDto) { return this.work.listReminders(q); }
  @Post('reminders') @RequirePermissions('management.edit') @Audit('management.reminder_create', 'academy_event')
  createReminder(@Body() dto: ReminderDto) { return this.work.createReminder(dto); }
  @Patch('reminders/:id') @RequirePermissions('management.edit') @Audit('management.reminder_update', 'academy_event')
  updateReminder(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReminderDto) { return this.work.updateReminder(id, dto as any); }
  @Delete('reminders/:id') @RequirePermissions('management.edit') @Audit('management.reminder_delete', 'academy_event')
  removeReminder(@Param('id', ParseUUIDPipe) id: string) { return this.work.removeReminder(id); }


  // Suppliers and payables
  @Get('suppliers') @RequirePermissions('payable.view')
  suppliers(@Query() q: SupplierQueryDto) { return this.payables.listSuppliers(q); }
  @Post('suppliers') @RequirePermissions('payable.edit') @Audit('payable.supplier_create', 'mgmt_supplier')
  createSupplier(@Body() dto: SupplierDto) { return this.payables.createSupplier(dto as any); }
  @Patch('suppliers/:id') @RequirePermissions('payable.edit') @Audit('payable.supplier_update', 'mgmt_supplier')
  updateSupplier(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSupplierDto) { return this.payables.updateSupplier(id, dto as any); }
  @Get('payables') @RequirePermissions('payable.view')
  listPayables(@Query() q: PayableQueryDto) { return this.payables.listPayables(q); }
  @Get('payables/:id') @RequirePermissions('payable.view')
  getPayable(@Param('id', ParseUUIDPipe) id: string) { return this.payables.getPayable(id); }
  @Post('payables') @RequirePermissions('payable.edit') @Audit('payable.create', 'mgmt_payable')
  createPayable(@Body() dto: PayableDto, @CurrentUser() u: AuthUser) { return this.payables.createPayable(dto as any, u.id); }
  @Patch('payables/:id') @RequirePermissions('payable.edit') @Audit('payable.update', 'mgmt_payable')
  updatePayable(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePayableDto) { return this.payables.updatePayable(id, dto as any); }
  @Post('payables/:id/approve') @HttpCode(200) @RequirePermissions('payable.approve') @Audit('payable.approve', 'mgmt_payable')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.payables.approve(id, u.id); }
  @Delete('payables/:id') @RequirePermissions('payable.edit') @Audit('payable.delete', 'mgmt_payable')
  removePayable(@Param('id', ParseUUIDPipe) id: string) { return this.payables.remove(id); }
  @Post('payables/:id/document') @HttpCode(200) @RequirePermissions('payable.edit') @Audit('payable.document', 'mgmt_payable')
  attach(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DocumentDto) { return this.payables.attach(id, dto); }
  @Get('payables/:id/document') @RequirePermissions('payable.view')
  async document(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const d = await this.payables.document(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${d.name.replace(/[^\w .-]/g, '_')}"`);
    res.send(d.content);
  }

  // Season planner
  @Get('plans') @RequirePermissions('planner.view')
  plans() { return this.planner.list(); }
  @Post('plans') @RequirePermissions('planner.edit') @Audit('planner.create', 'season_plan')
  createPlan(@Body() dto: NewPlanDto, @CurrentUser() u: AuthUser) { return this.planner.create(dto.season, u); }
  @Get('plans/:id') @RequirePermissions('planner.view')
  plan(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.planner.get(id, u); }
  @Patch('plans/:id') @RequirePermissions('planner.edit') @Audit('planner.save', 'season_plan')
  savePlan(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SavePlanDto, @CurrentUser() u: AuthUser) { return this.planner.save(id, dto.data, u); }
  @Post('plans/:id/start-teams') @HttpCode(200) @RequirePermissions('planner.edit', 'team.view') @Audit('planner.start_teams', 'season_plan')
  startTeams(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.planner.startTeams(id, u); }
  @Post('plans/:id/start-prices') @HttpCode(200) @RequirePermissions('planner.edit', 'invoice.view') @Audit('planner.start_prices', 'season_plan')
  startPrices(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.planner.startPrices(id, u); }
  @Post('plans/:id/finalise') @HttpCode(200) @RequirePermissions('planner.edit')
  @ApiOperation({ summary: 'Lock a dated, numbered version (audited with the version)' })
  finalise(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.planner.finalise(id, u); }
  @Get('plan-versions/:id') @RequirePermissions('planner.view')
  version(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.planner.getVersion(id, u); }
  @Get('plan-versions/:id/pdf') @RequirePermissions('planner.view')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Res() res: Response) {
    const r = await this.planner.pdf(id, u);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${r.name}"`);
    res.send(r.buffer);
  }
  @Post('plan-versions/:id/apply') @HttpCode(200) @RequirePermissions('planner.apply')
  @ApiOperation({ summary: 'Create the new season (not active) from a finalised version; safe to run again' })
  apply(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ApplyDto, @CurrentUser() u: AuthUser) { return this.planner.apply(id, dto.confirm, u); }

  // Playbook
  @Get('playbook') @RequirePermissions('playbook.view')
  @ApiOperation({ summary: 'Call guide, refund policy, rulings and how-to notes for the user\'s role, with live values filled in' })
  playbookList(@Query() q: PlaybookQueryDto, @CurrentUser() u: AuthUser) { return this.playbook.list(q, u); }
  @Post('playbook') @RequirePermissions('playbook.edit') @Audit('playbook.create', 'mgmt_playbook_entry')
  createEntry(@Body() dto: PlaybookDto, @CurrentUser() u: AuthUser) { return this.playbook.create(dto, u.id); }
  @Patch('playbook/:id') @RequirePermissions('playbook.edit') @Audit('playbook.update', 'mgmt_playbook_entry')
  updateEntry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePlaybookDto, @CurrentUser() u: AuthUser) { return this.playbook.update(id, dto, u.id); }
  @Delete('playbook/:id') @RequirePermissions('playbook.edit') @Audit('playbook.delete', 'mgmt_playbook_entry')
  removeEntry(@Param('id', ParseUUIDPipe) id: string) { return this.playbook.remove(id); }
  @Get('playbook/quote/late-joiner') @RequirePermissions('playbook.view', 'invoice.view')
  @ApiOperation({ summary: 'Late-joiner quote from the price list and the proration service (same as the invoice)' })
  lateJoiner(@Query() q: LateJoinerQueryDto) { return this.playbook.lateJoinerQuote(q); }
  @Get('playbook/quote/instalments') @RequirePermissions('playbook.view', 'invoice.view')
  instalments(@Query() q: InstalmentQueryDto) { return this.playbook.instalmentQuote(q); }
}
