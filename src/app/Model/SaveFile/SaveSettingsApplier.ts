import {Injectable} from '@angular/core';
import {VersionManager} from '@src/Model/Data/VersionManager';
import {GameManager} from '@src/Model/Game/GameManager';
import {MapPlanDefaults} from '@src/Model/Map/MapPlanDefaults';
import {ResourceAreaCalculator} from '@src/Model/Map/ResourceAreaCalculator';
import {WorldNodesManager} from '@src/Model/Map/WorldNodesManager';
import {PlanSettings} from '@src/Model/Planner/PlanSettings';

/** Puts what a save file gave into a plan's or folder's settings. */
@Injectable({providedIn: 'root'})
export class SaveSettingsApplier
{

	public constructor(
		private readonly areas: ResourceAreaCalculator,
		private readonly worldNodes: WorldNodesManager,
		private readonly versionManager: VersionManager,
		private readonly games: GameManager,
	)
	{
	}

	public apply(settings: PlanSettings, patch: Partial<PlanSettings>): PlanSettings
	{
		if (patch.mapConveyors === undefined) {
			return {...settings, ...patch};
		}
		// A save says nothing about the miner picked on the map, so that choice stays.
		const mapConveyors = {...(settings.mapConveyors ?? MapPlanDefaults.CONVEYORS), ...patch.mapConveyors};
		const result = {...settings, ...patch, mapConveyors};
		const world = this.worldNodes.nodes();
		const data = this.versionManager.activeVersionData();
		return result.resourceArea && world !== null && data !== null
			? this.areas.recount(result, world, data, this.games.taken())
			: result;
	}

}
