/**
 * Error-code mapping shared by every join path (join by code, public-game
 * join). The keys mirror the error codes of the join_game_by_code /
 * join_public_game RPCs (migrations 00002/00005).
 */

export type JoinErrorCode =
  | 'not_authenticated'
  | 'too_many_attempts'
  | 'invalid_code'
  | 'not_found'
  | 'not_public'
  | 'is_owner'
  | 'game_archived'
  | 'game_not_open'
  | 'game_paused'
  | 'game_full'
  | 'already_joined'
  | 'unknown';

export const JOIN_ERROR_MESSAGES: Record<JoinErrorCode, string> = {
  not_authenticated: 'Sign in with a Player account before joining a Game.',
  too_many_attempts: 'Too many code attempts. Wait a few minutes and try again.',
  invalid_code: 'That code is not valid. Check it with your Game Master.',
  not_found: 'That game no longer exists. Double-check the code or link.',
  not_public: 'This game is private — ask the Game Master for a join code.',
  is_owner: 'You own this game.',
  game_archived: 'This Game is archived and no longer accepts Players.',
  game_not_open: 'This Game has not opened yet. Ask your Game Master to activate it.',
  game_paused: 'This Game is paused right now. Ask your Game Master to activate it.',
  game_full: 'This Game is full - no open player slots left.',
  already_joined: 'You are already a member of this Game.',
  unknown: 'Could not connect right now. Try again later.',
};
