import { Firestore } from '@google-cloud/firestore';
import { ActionProposalDetail } from './types';
import { resolvePolicy } from './resolvePolicy';
import { logAction, updateActionLog } from './logAction';
import { proposeAction } from './proposeAction';
import { getLogger } from '../bot/utils/logger';

export type Executor = () => Promise<Record<string, unknown>>;

export type ExecuteResult =
  | { status: 'observed'; action_id: string }
  | { status: 'proposed'; action_id: string }
  | { status: 'executed'; action_id: string; outcome: Record<string, unknown> }
  | { status: 'failed';   action_id: string; error: string };

export async function executeIfAllowed(
  domain: string,
  actionType: string,
  userId: string,
  telegramChatId: string,
  proposal: ActionProposalDetail,
  executor: Executor,
  db: Firestore
): Promise<ExecuteResult> {
  const logger = getLogger();
  const policy = await resolvePolicy(domain, actionType, userId, db);

  logger.info('executeIfAllowed', {
    domain,
    action_type: actionType,
    policy_level: policy.level,
    urgency: policy.default_urgency,
  });

  if (policy.level === 'observe') {
    const action_id = await logAction({
      user_id: userId,
      domain,
      action_type: actionType,
      description: proposal.description,
      status: 'observed',
      autonomy_level: 'observe',
      urgency: policy.default_urgency,
      payload: proposal.payload,
    }, db);

    return { status: 'observed', action_id };
  }

  if (policy.level === 'supervised') {
    const action_id = await logAction({
      user_id: userId,
      domain,
      action_type: actionType,
      description: proposal.description,
      status: 'proposed',
      autonomy_level: 'supervised',
      urgency: policy.default_urgency,
      payload: proposal.payload,
    }, db);

    await proposeAction(action_id, proposal, policy.default_urgency, telegramChatId);
    return { status: 'proposed', action_id };
  }

  // policy.level === 'auto'
  const action_id = await logAction({
    user_id: userId,
    domain,
    action_type: actionType,
    description: proposal.description,
    status: 'proposed',
    autonomy_level: 'auto',
    urgency: policy.default_urgency,
    payload: proposal.payload,
  }, db);

  try {
    const outcome = await executor();
    await updateActionLog(userId, action_id, { status: 'executed', outcome }, db);
    logger.info('Action auto-executed', { action_id, domain, action_type: actionType });
    return { status: 'executed', action_id, outcome };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await updateActionLog(userId, action_id, { status: 'failed', outcome: { error } }, db);
    logger.error('Auto-execution failed', { action_id, domain, action_type: actionType, error });
    return { status: 'failed', action_id, error };
  }
}
