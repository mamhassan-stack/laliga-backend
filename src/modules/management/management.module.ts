import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AcademyEvent, MgmtDecision, MgmtPayable, MgmtPlaybookEntry, MgmtSeasonPlan, MgmtSeasonPlanVersion, MgmtSupplier, MgmtTask,
  PriceListEntry, Season, Team, Term, User,
} from '../../database/entities';
import { AcademyCalendarModule } from '../academy-calendar/academy-calendar.module';
import { CompetitionsModule } from '../competitions/competitions.module';
import { FinanceModule } from '../finance/finance.module';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RegistrationModule } from '../registration/registration.module';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { StructureModule } from '../structure/structure.module';
import { TeamsModule } from '../teams/teams.module';
import { ManagementController } from './management.controller';
import { ManagementBridge } from './system-bridge';
import { ManagementWorkService } from './work.service';
import { ManagementPayablesService } from './payables.service';
import { ManagementPlaybookService } from './playbook.service';
import { ManagementTodayService } from './today.service';
import { ManagementPlannerService } from './planner.service';

/**
 * The Management hub (Mahmoud's brief, 27 Nov 2026): Today, Tasks & decisions, Payables,
 * Season planner and Playbook (the Finance recap was dropped by Karim, 29 Nov 2026). It reads the other modules through their services and
 * writes only its own tables — except the planner's Apply, which creates a new season through
 * the existing services. See system-bridge.ts for the three readings other copies may hold.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      MgmtTask, MgmtDecision, MgmtSupplier, MgmtPayable, MgmtSeasonPlan, MgmtSeasonPlanVersion, MgmtPlaybookEntry,
      AcademyEvent, PriceListEntry, Season, Term, Team, User,
    ]),
    AcademyCalendarModule, CompetitionsModule, FinanceModule, InventoryModule, NotificationsModule,
    RegistrationModule, SchedulingModule, StructureModule, TeamsModule,
  ],
  controllers: [ManagementController],
  providers: [
    ManagementBridge, ManagementWorkService, ManagementPayablesService, ManagementPlaybookService,
    ManagementTodayService, ManagementPlannerService,
  ],
})
export class ManagementModule {}
