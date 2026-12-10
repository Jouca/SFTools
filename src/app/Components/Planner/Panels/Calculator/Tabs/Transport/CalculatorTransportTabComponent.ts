import {ChangeDetectionStrategy, Component} from '@angular/core';
import {GameIconComponent} from '@src/Components/Common/GameIconComponent';
import {InfoNoteComponent} from '@src/Components/Common/InfoNoteComponent';
import {VersionManager} from '@src/Model/Data/VersionManager';
import {ConveyorTiers} from '@src/Model/Map/ConveyorTiers';
import {MapPlanDefaults} from '@src/Model/Map/MapPlanDefaults';
import {ManifoldMode} from '@src/Model/Planner/Belts/Manifold';
import {MapConveyors} from '@src/Model/Planner/MapConveyors';
import {PlanManager} from '@src/Model/Planner/PlanManager';
import {SaveSettingsApplier} from '@src/Model/SaveFile/SaveSettingsApplier';
import {SettingsManager} from '@src/Model/Settings/SettingsManager';

/** The fastest belt and pipe the player has: the same setting the map tools use. */
@Component({
	selector: 'calculator-transport-tab',
	templateUrl: './CalculatorTransportTabComponent.html',
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [GameIconComponent, InfoNoteComponent],
	styles: `
		.tier {
			width: 6rem;
		}
	`,
})
export class CalculatorTransportTabComponent
{

	/** The two rows of choices; the class names find the building's icon. */
	public readonly kinds = [
		{key: 'beltMark', label: 'Belt', rates: ConveyorTiers.BELTS, classNames: ConveyorTiers.BELTS.map((_, i) => `Desc_ConveyorBeltMk${i + 1}_C`)},
		{key: 'pipeMark', label: 'Pipe', rates: ConveyorTiers.PIPES, classNames: ['Desc_Pipeline_C', 'Desc_PipelineMK2_C']},
	] as const;

	public readonly modes: ReadonlyArray<{key: ManifoldMode; label: string; hint: string}> = [
		{key: 'balanced', label: 'Balanced', hint: 'Rows of similar size'},
		{key: 'full', label: 'Fill each line', hint: 'Full lines first, the rest on the last one'},
	];

	public constructor(
		private readonly planManager: PlanManager,
		private readonly applier: SaveSettingsApplier,
		private readonly versionManager: VersionManager,
		private readonly settings: SettingsManager,
	)
	{
	}

	public get mode(): ManifoldMode
	{
		return this.settings.graph().manifoldMode;
	}

	public get showRows(): boolean
	{
		return this.settings.graph().showMachineRows;
	}

	public setMode(manifoldMode: ManifoldMode): void
	{
		this.settings.updateGraph({manifoldMode});
	}

	public setShowRows(showMachineRows: boolean): void
	{
		this.settings.updateGraph({showMachineRows});
	}

	public get conveyors(): MapConveyors
	{
		return this.planManager.activeSettings()?.mapConveyors ?? MapPlanDefaults.CONVEYORS;
	}

	public icon(className: string): string | null
	{
		return this.versionManager.activeVersionData()?.iconForClassName(className) ?? null;
	}

	/** The belt belongs to the resource settings, which a folder can fix for its plans. */
	public get fixedBy(): string | null
	{
		const plan = this.planManager.activePlan();
		const folder = plan === null ? null : this.planManager.fixedFolderOf(plan);
		return folder !== null && folder.fixedGroups.includes('resources') ? folder.name : null;
	}

	public get locked(): boolean
	{
		return this.planManager.activePlanReadOnly() || this.fixedBy !== null;
	}

	public set(key: 'beltMark' | 'pipeMark', value: number): void
	{
		const settings = this.planManager.activeSettings();
		if (settings !== null && !this.locked) {
			this.planManager.updateActiveSettings(this.applier.apply(settings, {mapConveyors: {...this.conveyors, [key]: value}}));
		}
	}

}
