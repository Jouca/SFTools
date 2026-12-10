/** Plain arithmetic behind the belt advice: no game data and no framework in here. */

/** 'balanced': rows of similar size. 'full': every line filled up before the next one starts. */
export type ManifoldMode = 'balanced' | 'full';

export interface ManifoldSplit
{
	/** Machine indexes per row. */
	readonly rows: number[][];
	/** One machine alone moves more than a line can carry, so no split is enough. */
	readonly over: boolean;
}

export class Manifold
{

	private static readonly EPSILON = 1e-6;

	/** The slowest mark carrying the rate; the best one when none does. */
	public static markFor(rate: number, tiers: ReadonlyArray<number>, bestMark: number): number
	{
		const index = tiers.slice(0, bestMark).findIndex(capacity => rate <= capacity + Manifold.EPSILON);
		return index === -1 ? bestMark : index + 1;
	}

	public static linesFor(rate: number, capacity: number): number
	{
		return Math.max(1, Math.ceil((rate - Manifold.EPSILON) / capacity));
	}

	/**
	 * The fewest rows of whole machines in which every item stays within its line. machines[m][i] is what machine m
	 * moves of item i, capacities[i] what one line of that item carries.
	 */
	public static split(machines: number[][], capacities: number[], mode: ManifoldMode = 'balanced'): ManifoldSplit
	{
		if (machines.length === 0) {
			return {rows: [], over: false};
		}
		const over = machines.some(machine => machine.some((rate, i) => rate > capacities[i] + Manifold.EPSILON));
		if (mode === 'full') {
			return {rows: Manifold.filled(machines, capacities), over};
		}
		const least = Math.max(1, ...capacities.map((capacity, i) =>
			Manifold.linesFor(machines.reduce((sum, machine) => sum + machine[i], 0), capacity)));

		for (let count = Math.min(least, machines.length); count < machines.length; count++) {
			const rows = Manifold.balanced(machines, count);
			if (rows.every(row => capacities.every((capacity, i) => Manifold.load(machines, row, i) <= capacity + Manifold.EPSILON))) {
				return {rows, over};
			}
		}
		return {rows: machines.map((_, index) => [index]), over};
	}

	public static load(machines: number[][], row: number[], item: number): number
	{
		return row.reduce((sum, index) => sum + machines[index][item], 0);
	}

	/** Fastest machines first, into the current row until one of its lines would overflow. */
	private static filled(machines: number[][], capacities: number[]): number[][]
	{
		const rows: number[][] = [];
		Manifold.fastestFirst(machines).forEach(index => {
			const row = rows[rows.length - 1];
			if (row !== undefined && capacities.every((capacity, i) => Manifold.load(machines, row, i) + machines[index][i] <= capacity + Manifold.EPSILON)) {
				row.push(index);
			} else {
				rows.push([index]);
			}
		});
		return rows;
	}

	private static fastestFirst(machines: number[][]): number[]
	{
		const total = (index: number) => machines[index].reduce((sum, rate) => sum + rate, 0);
		return machines.map((_, index) => index).sort((a, b) => total(b) - total(a));
	}

	/** Fastest machines first, each into the row with the fewest machines, then the lightest one. */
	private static balanced(machines: number[][], count: number): number[][]
	{
		const total = (index: number) => machines[index].reduce((sum, rate) => sum + rate, 0);
		const rows: number[][] = Array.from({length: count}, () => []);
		const loads: number[] = new Array(count).fill(0);
		Manifold.fastestFirst(machines).forEach(index => {
			let target = 0;
			for (let row = 1; row < count; row++) {
				if (rows[row].length < rows[target].length || (rows[row].length === rows[target].length && loads[row] < loads[target])) {
					target = row;
				}
			}
			rows[target].push(index);
			loads[target] += total(index);
		});
		return rows;
	}

}
