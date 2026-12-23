import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { apiResource } from './api-resource';
import {
  AssignKanbanCardUserPayload,
  BoardDetailDto,
  BoardDto,
  CreateBoardPayload,
  CreateKanbanCardPayload,
  CreateKanbanColumnPayload,
  MoveKanbanCardPayload,
  RenameKanbanCardPayload,
  RenamePayload
} from './board.model';

@Injectable({ providedIn: 'root' })
export class BoardService {
  private readonly http = inject(HttpClient);

  // Always the caller's own organization -- same convention as LeaveService/DepartmentService.
  boardsResource() {
    return apiResource<BoardDto[]>(() => '/api/boards');
  }

  // boardId() returning '' means "no board selected" -- apiResource skips the request when its
  // reactive source function returns undefined, so a falsy id is mapped to undefined here.
  boardDetailResource(boardId: () => string | null) {
    return apiResource<BoardDetailDto>(() => {
      const id = boardId();
      return id ? `/api/boards/${id}` : undefined;
    });
  }

  create(payload: CreateBoardPayload) {
    return this.http.post<string>('/api/boards', payload);
  }

  rename(boardId: string, payload: RenamePayload) {
    return this.http.patch<void>(`/api/boards/${boardId}/name`, payload);
  }

  // Its columns and cards go with it.
  delete(boardId: string) {
    return this.http.delete<void>(`/api/boards/${boardId}`);
  }

  createColumn(boardId: string, payload: CreateKanbanColumnPayload) {
    return this.http.post<string>(`/api/boards/${boardId}/columns`, payload);
  }

  renameColumn(boardId: string, columnId: string, payload: RenamePayload) {
    return this.http.patch<void>(`/api/boards/${boardId}/columns/${columnId}/name`, payload);
  }

  // The server refuses a column that still has cards.
  deleteColumn(boardId: string, columnId: string) {
    return this.http.delete<void>(`/api/boards/${boardId}/columns/${columnId}`);
  }

  createCard(boardId: string, columnId: string, payload: CreateKanbanCardPayload) {
    return this.http.post<string>(`/api/boards/${boardId}/columns/${columnId}/cards`, payload);
  }

  renameCard(boardId: string, columnId: string, cardId: string, payload: RenameKanbanCardPayload) {
    return this.http.patch<void>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}/title`, payload);
  }

  deleteCard(boardId: string, columnId: string, cardId: string) {
    return this.http.delete<void>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}`);
  }

  assignCardUser(boardId: string, columnId: string, cardId: string, payload: AssignKanbanCardUserPayload) {
    return this.http.patch<void>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}/assignee`, payload);
  }

  // columnId = the card's current column. Target must be another column of the same board.
  moveCard(boardId: string, columnId: string, cardId: string, payload: MoveKanbanCardPayload) {
    return this.http.patch<void>(`/api/boards/${boardId}/columns/${columnId}/cards/${cardId}/column`, payload);
  }
}
