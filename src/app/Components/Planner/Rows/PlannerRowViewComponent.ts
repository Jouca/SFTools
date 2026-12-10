import {AfterViewInit, ChangeDetectionStrategy, Component, effect, ElementRef, Injector, OnDestroy, untracked, ViewChild} from '@angular/core';
import {Export, Graph as X6Graph} from '@antv/x6';
import {ElkGraphLayouter} from '@src/Components/Planner/Canvas/ElkGraphLayouter';
import {PlannerEdgePresenter} from '@src/Components/Planner/Canvas/PlannerEdgePresenter';
import {PlannerNodePresenter} from '@src/Components/Planner/Canvas/PlannerNodePresenter';
import {PlannerShapeRegistry} from '@src/Components/Planner/Canvas/PlannerShapeRegistry';
import {PanelLayoutService} from '@src/Components/Planner/Panel/PanelLayoutService';
import {PlannerGraphService} from '@src/Components/Planner/PlannerGraphService';
import {RowGraphBuilder} from '@src/Model/Planner/Belts/RowGraphBuilder';
import {TransportAdvisor} from '@src/Model/Planner/Belts/TransportAdvisor';
import {Graph} from '@src/Model/Planner/Graph/Graph';
import {PlanManager} from '@src/Model/Planner/PlanManager';
import {SettingsManager} from '@src/Model/Settings/SettingsManager';

/** Covers the canvas with a read-only copy of the plan that has one block per manifold row. */
@Component({
	selector: 'planner-row-view',
	templateUrl: './PlannerRowViewComponent.html',
	changeDetection: ChangeDetectionStrategy.Eager,
	host: {style: 'position: absolute; inset: 0; background: var(--bs-body-bg); user-select: none;'},
})
export class PlannerRowViewComponent implements AfterViewInit, OnDestroy
{

	private static readonly FIT_PADDING = 40;

	@ViewChild('container') private containerRef!: ElementRef<HTMLElement>;

	private x6Graph: X6Graph | null = null;
	/** Layout is async; only the newest one is drawn. */
	private generation = 0;

	public constructor(
		private readonly injector: Injector,
		private readonly plannerGraph: PlannerGraphService,
		private readonly builder: RowGraphBuilder,
		private readonly advisor: TransportAdvisor,
		private readonly layouter: ElkGraphLayouter,
		private readonly nodePresenter: PlannerNodePresenter,
		private readonly edgePresenter: PlannerEdgePresenter,
		private readonly planManager: PlanManager,
		private readonly settings: SettingsManager,
		private readonly panelLayout: PanelLayoutService,
	)
	{
	}

	public get bannerLeft(): number
	{
		return this.panelLayout.canvasInsets().left + 8;
	}

	public get bannerTop(): number
	{
		return this.panelLayout.canvasInsets().top + 8;
	}

	public ngAfterViewInit(): void
	{
		effect(() => {
			this.plannerGraph.drawn();
			this.advisor.conveyors();
			this.advisor.mode();
			this.settings.graph();
			untracked(() => void this.render());
		}, {injector: this.injector});
	}

	public ngOnDestroy(): void
	{
		this.generation++;
		this.plannerGraph.setCoveringGraph(null);
		this.x6Graph?.dispose();
		this.x6Graph = null;
	}

	public fit(): void
	{
		const x6Graph = this.x6Graph;
		if (x6Graph === null) {
			return;
		}
		const insets = this.panelLayout.canvasInsets();
		const margin = PlannerRowViewComponent.FIT_PADDING;
		const padding = {left: insets.left + margin, right: insets.right + margin, top: insets.top + margin, bottom: insets.bottom + margin};
		x6Graph.zoomToFit({padding, maxScale: 1});
		x6Graph.translateBy((padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2);
	}

	public close(): void
	{
		this.settings.updateGraph({showMachineRows: false});
	}

	private async render(): Promise<void>
	{
		const generation = ++this.generation;
		const graph: Graph = this.builder.build(this.plannerGraph.currentGraph());
		await this.layouter.layout(graph.nodes, graph.edges, this.planManager.activePlan()?.settings.graph);
		if (generation !== this.generation) {
			return;
		}

		PlannerShapeRegistry.ensure(this.nodePresenter.nodeScale());
		this.x6Graph?.dispose();
		const x6Graph = new X6Graph({
			container: this.containerRef.nativeElement,
			autoResize: true,
			panning: true,
			mousewheel: true,
			interacting: false,
		});
		this.x6Graph = x6Graph;
		x6Graph.use(new Export());
		this.plannerGraph.setCoveringGraph(x6Graph);
		this.edgePresenter.applyCssVariables(x6Graph.container);

		const offsets = this.edgePresenter.parallelOffsets(graph);
		graph.nodes.forEach(node => x6Graph.addNode(this.nodePresenter.metadata(node, undefined, true)));
		graph.edges.forEach((edge, i) => x6Graph.addEdge(this.edgePresenter.metadata(edge, `row-edge-${i}`, offsets.get(edge), graph)));
		this.fit();
	}

}
