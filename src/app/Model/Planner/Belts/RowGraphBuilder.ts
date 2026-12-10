import {Injectable} from '@angular/core';
import {TransportAdvisor} from '@src/Model/Planner/Belts/TransportAdvisor';
import {Formulas} from '@src/Model/Planner/Formulas';
import {Graph} from '@src/Model/Planner/Graph/Graph';
import {GraphEdge} from '@src/Model/Planner/Graph/GraphEdge';
import {MachineRowNode} from '@src/Model/Planner/Belts/MachineRowNode';
import {Node} from '@src/Model/Planner/Solver/Response/Node';
import {RecipeNode} from '@src/Model/Planner/Solver/Response/RecipeNode';

/** A share of one connection that starts or ends at one block. */
interface Part
{
	readonly nodeId: string;
	amount: number;
}

/**
 * A copy of a graph in which every recipe needing several manifold rows is one node per row. Nothing in the result
 * is shared with the plan, so laying it out moves nothing there.
 */
@Injectable({providedIn: 'root'})
export class RowGraphBuilder
{

	private static readonly EPSILON = 1e-6;

	public constructor(
		private readonly transport: TransportAdvisor,
	)
	{
	}

	public build(graph: Graph): Graph
	{
		const nodes: Node[] = [];
		const rows = new Map<string, MachineRowNode[]>();
		graph.nodes.forEach(node => {
			const groups = node instanceof RecipeNode ? this.transport.rowGroups(node) : [];
			if (!(node instanceof RecipeNode) || groups.length < 2) {
				nodes.push(Object.assign(Object.create(Object.getPrototypeOf(node)) as Node, node));
				return;
			}
			const split = groups.map((row, i) => {
				const copy = new MachineRowNode(node, i, groups.length, node.efficiency() * Formulas.groupCapacity(row), row);
				copy.done = node.done;
				return copy;
			});
			rows.set(node.id, split);
			nodes.push(...split);
		});
		return {nodes, edges: this.connect(graph.edges, rows)};
	}

	/** Rows are filled one after the other, so a row's connections add up to what the row moves. */
	private connect(edges: GraphEdge[], rows: Map<string, MachineRowNode[]>): GraphEdge[]
	{
		const free = new Map<string, Part[]>();
		const take = (nodeId: string, itemClassName: string, input: boolean, amount: number): Part[] => {
			const split = rows.get(nodeId);
			if (split === undefined) {
				return [{nodeId, amount}];
			}
			const key = `${nodeId}|${input}|${itemClassName}`;
			let room = free.get(key);
			if (room === undefined) {
				room = split.map(row => ({
					nodeId: row.id,
					amount: (input ? row.inputs : row.outputs)
						.filter(io => io.item.className === itemClassName)
						.reduce((sum, io) => sum + io.maxAmount, 0),
				}));
				free.set(key, room);
			}
			const parts: Part[] = [];
			let left = amount;
			for (let i = 0; i < room.length && left > RowGraphBuilder.EPSILON; i++) {
				// The last row also takes whatever an edited plan moves beyond what the rows do.
				const share = i === room.length - 1 ? left : Math.min(left, room[i].amount);
				if (share <= RowGraphBuilder.EPSILON) {
					continue;
				}
				room[i].amount = Math.max(0, room[i].amount - share);
				parts.push({nodeId: room[i].nodeId, amount: share});
				left -= share;
			}
			return parts;
		};

		const result: GraphEdge[] = [];
		edges.forEach(edge => {
			const sources = take(edge.sourceId, edge.itemClassName, false, edge.amount);
			const targets = take(edge.targetId, edge.itemClassName, true, edge.amount);
			let s = 0;
			let t = 0;
			while (s < sources.length && t < targets.length) {
				const amount = Math.min(sources[s].amount, targets[t].amount);
				result.push({sourceId: sources[s].nodeId, targetId: targets[t].nodeId, itemClassName: edge.itemClassName, amount, done: edge.done});
				sources[s].amount -= amount;
				targets[t].amount -= amount;
				if (sources[s].amount <= RowGraphBuilder.EPSILON) {
					s++;
				}
				if (targets[t].amount <= RowGraphBuilder.EPSILON) {
					t++;
				}
			}
		});
		return result;
	}

}
