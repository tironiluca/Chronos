export interface BoardDto {
  id: string;
  organizationId: string;
  name: string;
  projectId: string | null;
}

export interface KanbanCardDto {
  id: string;
  columnId: string;
  title: string;
  assignedUserId: string | null;
  ganttTaskId: string | null;
}

export interface KanbanColumnDto {
  id: string;
  boardId: string;
  name: string;
  order: number;
  cards: KanbanCardDto[]; // top to bottom
}

export interface BoardDetailDto {
  id: string;
  organizationId: string;
  name: string;
  projectId: string | null;
  columns: KanbanColumnDto[];
}

// organizationId is NOT sent -- the server derives it from the caller's JWT, same convention
// as everywhere else (see BoardEndpoints/CreateBoardCommand).
export interface CreateBoardPayload {
  name: string;
  projectId: string | null;
}

// Boards and columns; a card has a title instead.
export interface RenamePayload {
  name: string;
}

export interface RenameKanbanCardPayload {
  title: string;
}

export interface CreateKanbanColumnPayload {
  name: string;
  order: number;
}

export interface CreateKanbanCardPayload {
  title: string;
  ganttTaskId: string | null;
}

export interface AssignKanbanCardUserPayload {
  userId: string | null;
}

export interface MoveKanbanCardPayload {
  targetColumnId: string; // can be the column it is in
  beforeCardId: string | null; // the card it goes above; null = the bottom
}
