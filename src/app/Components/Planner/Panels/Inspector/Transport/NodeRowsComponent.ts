import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {GameIconComponent} from '@src/Components/Common/GameIconComponent';
import {MachineRow, TransportAdvisor} from '@src/Model/Planner/Belts/TransportAdvisor';
import {RecipeNode} from '@src/Model/Planner/Solver/Response/RecipeNode';
import {RateFormatter} from '@src/Model/RateFormatter';

interface RowGroup
{
	readonly count: number;
	readonly row: MachineRow;
}

/** The node's machines as manifold rows, identical rows listed once. */
@Component({
	selector: 'node-rows',
	templateUrl: './NodeRowsComponent.html',
	changeDetection: ChangeDetectionStrategy.Eager,
	imports: [GameIconComponent],
})
export class NodeRowsComponent
{

	@Input({required: true}) public node!: RecipeNode;

	public constructor(
		private readonly advisor: TransportAdvisor,
		public readonly rateFormatter: RateFormatter,
	)
	{
	}

	public get view(): {total: number; over: boolean; groups: RowGroup[]}
	{
		const {rows, over} = this.advisor.rows(this.node);
		const groups = new Map<string, RowGroup>();
		rows.forEach(row => {
			const key = JSON.stringify([row.clocks, row.items.map(item => this.rateFormatter.amount(item.rate))]);
			groups.set(key, {row, count: (groups.get(key)?.count ?? 0) + 1});
		});
		return {total: rows.length, over, groups: [...groups.values()]};
	}

}
