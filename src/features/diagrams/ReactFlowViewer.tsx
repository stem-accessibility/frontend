import { useMemo, type CSSProperties } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  ControlButton,
  MiniMap,
  MarkerType,
  useReactFlow,
  useStore,
  type ReactFlowState,

  type EdgeTypes,
  type DefaultEdgeOptions,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';
import type { FlowchartData } from '../../types/types';
import {ShapeNodeViewer} from './react-flow/shape-node';
import MiniMapNode from './react-flow/minimap-node';
import { EditableEdgeComponent } from './react-flow/editable-edge';
import { transformEditorFlowchartData } from '../../services/utils';

const nodeTypes = {
  shape: ShapeNodeViewer,
  custom: ShapeNodeViewer,
};

const edgeTypes: EdgeTypes = {
  editable: EditableEdgeComponent,
  'editable-edge': EditableEdgeComponent,
};

const defaultEdgeOptions: DefaultEdgeOptions = {
  type: 'editable',
  markerEnd: { type: MarkerType.ArrowClosed },
  style: { strokeWidth: 2 },
};

const fitViewOptions = { padding: 0.4 };
const proOptions = { account: 'paid-pro', hideAttribution: true };

const atMinZoom = (state: ReactFlowState) => state.transform[2] <= state.minZoom;
const atMaxZoom = (state: ReactFlowState) => state.transform[2] >= state.maxZoom;

const zoomControlsStyle = {
  '--xy-controls-button-background-color': '#fefefe',
  '--xy-controls-button-background-color-hover': '#f4f4f4',
  '--xy-controls-button-color': 'inherit',
  '--xy-controls-button-border-color': '#eee',
  '--xy-controls-box-shadow': '0 0 2px 1px rgba(0, 0, 0, 0.08)',
} as CSSProperties;

function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const minZoomReached = useStore(atMinZoom);
  const maxZoomReached = useStore(atMaxZoom);
  const dim = (reached: boolean): CSSProperties =>
    reached ? { cursor: 'default', opacity: 0.4 } : {};

  return (
    <div
      role="group"
      aria-label="Zoom the flowchart"
      className="react-flow__panel react-flow__controls bottom left vertical"
      style={zoomControlsStyle}
    >
      <ControlButton
        aria-label="Zoom in"
        title="Zoom in"
        aria-disabled={maxZoomReached}
        style={dim(maxZoomReached)}
        onClick={() => !maxZoomReached && zoomIn()}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M32 18.133H18.133V32h-4.266V18.133H0v-4.266h13.867V0h4.266v13.867H32z" />
        </svg>
      </ControlButton>
      <ControlButton
        aria-label="Zoom out"
        title="Zoom out"
        aria-disabled={minZoomReached}
        style={dim(minZoomReached)}
        onClick={() => !minZoomReached && zoomOut()}
      >
        <svg viewBox="0 0 32 5" aria-hidden="true">
          <path d="M0 0h32v4.2H0z" />
        </svg>
      </ControlButton>
      <ControlButton aria-label="Fit view" title="Fit view" onClick={() => fitView(fitViewOptions)}>
        <svg viewBox="0 0 32 30" aria-hidden="true">
          <path d="M3.692 4.63c0-.53.4-.938.939-.938h5.215V0H4.708C2.13 0 0 2.054 0 4.63v5.216h3.692V4.631zM27.354 0h-5.2v3.692h5.17c.53 0 .984.4.984.939v5.215H32V4.631A4.624 4.624 0 0027.354 0zm.954 24.83c0 .532-.4.94-.939.94h-5.215v3.768h5.215c2.577 0 4.631-2.13 4.631-4.707v-5.139h-3.692v5.139zm-23.677.94c-.531 0-.939-.4-.939-.94v-5.138H0v5.139c0 2.577 2.13 4.707 4.708 4.707h5.138V25.77H4.631z" />
        </svg>
      </ControlButton>
    </div>
  );
}

type FlowchartViewerProps = {
  flowchartData: FlowchartData;
  height?: number | string;
  /** The overview map covers part of small previews; callers can turn it off. */
  showMiniMap?: boolean;
  /** Hide only the flowchart picture when an equivalent text representation is available. */
  hiddenFromAssistiveTech?: boolean;
};

export function FlowchartViewer({
  flowchartData,
  height = 420,
  showMiniMap = true,
  hiddenFromAssistiveTech = false,
}: FlowchartViewerProps) {
  const { nodes, edges } = useMemo(
    () => transformEditorFlowchartData(flowchartData),
    [flowchartData]
  );

  const frameStyle: CSSProperties = {
    width: '100%',
    height,
    border: '1px solid black',
    borderRadius: 8,
    overflow: 'hidden',
  };

  const flow = (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultEdgeOptions={defaultEdgeOptions}
      fitView
      fitViewOptions={fitViewOptions}
      proOptions={proOptions}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      edgesFocusable={!hiddenFromAssistiveTech}
      nodesFocusable={!hiddenFromAssistiveTech}
      panOnDrag={true}
      zoomOnScroll={true}
      zoomOnPinch={true}
      zoomOnDoubleClick={false}
    >
      <Background />
      {!hiddenFromAssistiveTech && <Controls />}
      {showMiniMap && <MiniMap zoomable draggable nodeComponent={MiniMapNode} />}
    </ReactFlow>
  );

  if (!hiddenFromAssistiveTech) {
    return (
      <div style={frameStyle} aria-label="Digital STEM image viewer">
        {flow}
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      <div style={{ ...frameStyle, position: 'relative' }}>
        <div aria-hidden="true" data-testid="flowchart-picture" style={{ width: '100%', height: '100%' }}>
          {flow}
        </div>
        <ZoomControls />
      </div>
    </ReactFlowProvider>
  );
}