import {computed, Injectable, Signal} from '@angular/core';
import {ItemForm} from '@src/Model/API/Schema/Data/Parts/ItemForm';
import {Item} from '@src/Model/Data/Entities/Item';
import {VersionManager} from '@src/Model/Data/VersionManager';
import {ConveyorTiers} from '@src/Model/Map/ConveyorTiers';
import {MapPlanDefaults} from '@src/Model/Map/MapPlanDefaults';
import {Manifold, ManifoldMode} from '@src/Model/Planner/Belts/Manifold';
import {Formulas} from '@src/Model/Planner/Formulas';
import {Graph} from '@src/Model/Planner/Graph/Graph';
import {GraphEdge} from '@src/Model/Planner/Graph/GraphEdge';
import {MapConveyors} from '@src/Model/Planner/MapConveyors';
import {PlanManager} from '@src/Model/Planner/PlanManager';
import {MachineGroup} from '@src/Model/Planner/Solver/Response/MachineGroup';
import {RecipeNode} from '@src/Model/Planner/Solver/Response/RecipeNode';
import {SettingsManager} from '@src/Model/Settings/SettingsManager';

export interface EdgeTransport
{
	readonly pipe: boolean;
	readonly lines: number;
	readonly mark: number;
	/** The busiest line. */
	readonly lineRate: number;
	readonly over: boolean;
}

export interface RowItem
{
	readonly item: Item;
	readonly input: boolean;
	readonly rate: number;
	readonly pipe: boolean;
	readonly mark: number;
}

export interface MachineRow
{
	readonly machines: number;
	readonly clocks: {readonly machines: number; readonly clockSpeed: number}[];
	readonly items: RowItem[];
}

export interface NodeRows
{
	readonly rows: MachineRow[];
	readonly over: boolean;
}

interface Port
{
	readonly item: Item;
	readonly input: boolean;
}

interface NodeMachines
{
	readonly ports: Port[];
	/** One entry per machine: the group it belongs to. */
	readonly groups: MachineGroup[];
	/** Per machine, per port. */
	readonly rates: number[][];
}

/** How the active plan's connections and machines fit on its fastest belt and pipe. */
@Injectable({providedIn: 'root'})
export class TransportAdvisor
{

	public readonly conveyors: Signal<MapConveyors>;

	public readonly mode: Signal<ManifoldMode>;

	public constructor(
		planManager: PlanManager,
		settings: SettingsManager,
		private readonly versionManager: VersionManager,
	)
	{
		this.mode = computed(() => settings.graph().manifoldMode);
		this.conveyors = computed(
			() => planManager.activePlan()?.settings.mapConveyors ?? MapPlanDefaults.CONVEYORS,
			{equal: (a, b) => a.beltMark === b.beltMark && a.pipeMark === b.pipeMark},
		);
	}

	public edge(edge: GraphEdge, graph: Graph): EdgeTransport | null
	{
		const item = this.versionManager.activeItem(edge.itemClassName);
		if (!item || edge.amount <= 1e-6) {
			return null;
		}
		const {pipe, tiers, best, capacity} = this.line(item);
		let lines = Manifold.linesFor(edge.amount, capacity);
		let lineRate = this.mode() === 'full' ? Math.min(edge.amount, capacity) : edge.amount / lines;
		let over = false;

		// A connection that is a node's only one for this item has to follow that node's whole machines.
		[{nodeId: edge.targetId, input: true}, {nodeId: edge.sourceId, input: false}].forEach(end => {
			const node = graph.nodes.find(candidate => candidate.id === end.nodeId);
			const siblings = graph.edges.filter(other => other.itemClassName === edge.itemClassName
				&& (end.input ? other.targetId : other.sourceId) === end.nodeId);
			if (!(node instanceof RecipeNode) || siblings.length !== 1) {
				return;
			}
			const machines = this.machines(node);
			const port = machines.ports.findIndex(p => p.input === end.input && p.item.className === edge.itemClassName);
			if (port === -1) {
				return;
			}
			const rates = machines.rates.map(rate => [rate[port]]);
			const split = Manifold.split(rates, [capacity], this.mode());
			over = over || split.over;
			if (split.rows.length >= lines) {
				lines = split.rows.length;
				lineRate = Math.max(...split.rows.map(row => Manifold.load(rates, row, 0)));
			}
		});

		return {pipe, lines, mark: Manifold.markFor(lineRate, tiers, best), lineRate, over};
	}

	public rows(node: RecipeNode): NodeRows
	{
		const machines = this.machines(node);
		const split = this.split(machines);

		const rows = split.rows.map(row => {
			const clocks = new Map<number, number>();
			row.forEach(index => clocks.set(machines.groups[index].clockSpeed, (clocks.get(machines.groups[index].clockSpeed) ?? 0) + 1));
			return {
				machines: row.length,
				clocks: [...clocks].map(([clockSpeed, count]) => ({machines: count, clockSpeed})),
				items: machines.ports.map((port, i) => {
					const {pipe, tiers, best} = this.line(port.item);
					const rate = Manifold.load(machines.rates, row, i);
					return {item: port.item, input: port.input, rate, pipe, mark: Manifold.markFor(rate, tiers, best)};
				}),
			};
		});
		return {rows, over: split.over};
	}

	/** The node's machine groups, cut along its manifold rows. */
	public rowGroups(node: RecipeNode): MachineGroup[][]
	{
		const machines = this.machines(node);
		return this.split(machines).rows.map(row => {
			const counts = new Map<MachineGroup, number>();
			row.forEach(index => counts.set(machines.groups[index], (counts.get(machines.groups[index]) ?? 0) + 1));
			return [...counts].map(([group, count]) => ({...group, machines: count}));
		});
	}

	private split(machines: NodeMachines): {rows: number[][]; over: boolean}
	{
		return Manifold.split(machines.rates, machines.ports.map(port => this.line(port.item).capacity), this.mode());
	}

	private machines(node: RecipeNode): NodeMachines
	{
		const ports: Port[] = [
			...node.recipe.ingredients.map(ingredient => ({item: ingredient.item, input: true})),
			...node.recipe.products.map(product => ({item: product.item, input: false})),
		];
		const cycles = Formulas.referenceCycles(node.recipe, node.machine) * node.efficiency();
		const groups: MachineGroup[] = [];
		const rates: number[][] = [];
		node.groups.forEach(group => {
			const groupCycles = cycles * group.clockSpeed / 100;
			const boost = Formulas.sloopOutputMultiplier(node.machine, group.sloops);
			const rate = [
				...node.recipe.ingredients.map(ingredient => ingredient.amount * groupCycles),
				...node.recipe.products.map(product => product.amount * groupCycles * boost),
			];
			for (let i = 0; i < group.machines; i++) {
				groups.push(group);
				rates.push(rate);
			}
		});
		return {ports, groups, rates};
	}

	private line(item: Item): {pipe: boolean; tiers: ReadonlyArray<number>; best: number; capacity: number}
	{
		const pipe = item.form !== ItemForm.Solid;
		const tiers = pipe ? ConveyorTiers.PIPES : ConveyorTiers.BELTS;
		const mark = pipe ? this.conveyors().pipeMark : this.conveyors().beltMark;
		const best = Math.min(Math.max(1, mark), tiers.length);
		return {pipe, tiers, best, capacity: tiers[best - 1]};
	}

}
