import {SaveSettingsSummary} from '@src/Model/SaveFile/SaveSettingsSummary';

export interface SaveSettingsMapResult
{
	/** The fastest belt and pipe unlocked; undefined when the save shows no belt at all. */
	readonly mapConveyors: {readonly beltMark: number; readonly pipeMark: number} | undefined;
	readonly enabledRecipes: string[];
	readonly disabledMachines: string[] | undefined;
	readonly enabledFuels: Record<string, string[]> | undefined;
	readonly summary: SaveSettingsSummary;
}
