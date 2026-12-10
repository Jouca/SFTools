import {MachineGroup} from '@src/Model/Planner/Solver/Response/MachineGroup';
import {RecipeNode} from '@src/Model/Planner/Solver/Response/RecipeNode';

/** One manifold row of a recipe node, for the row view only: never part of a plan. */
export class MachineRowNode extends RecipeNode
{

	public constructor(
		node: RecipeNode,
		private readonly row: number,
		private readonly rowCount: number,
		target: number,
		groups: MachineGroup[],
	)
	{
		super(`${node.id}~row${row}`, target, groups, node.machine, node.recipe);
	}

	public override getDisplayName(): string
	{
		return `${this.recipe.name} ${this.row + 1}/${this.rowCount}`;
	}

}
