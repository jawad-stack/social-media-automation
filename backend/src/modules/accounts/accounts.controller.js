import {
  deleteSocialAccount,
  disconnectSocialAccount,
  getSocialAccountById,
  listSocialAccounts,
  revalidateSocialAccount,
  updateAccountAutoSchedule,
  updateAccountScheduleConfig,
  updateSocialAccountDetails,
} from './accounts.service.js';

export async function handleListAccounts(req, res, next) {
  try {
    const accounts = await listSocialAccounts(req.user.id);
    res.status(200).json({ success: true, data: { accounts } });
  } catch (error) {
    next(error);
  }
}

export async function handleGetAccount(req, res, next) {
  try {
    const account = await getSocialAccountById(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleDisconnectAccount(req, res, next) {
  try {
    const account = await disconnectSocialAccount(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleValidateAccount(req, res, next) {
  try {
    const account = await revalidateSocialAccount(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateAccountAutoSchedule(req, res, next) {
  try {
    const account = await updateAccountAutoSchedule(
      req.user.id,
      req.params.id,
      req.body.autoScheduleEnabled
    );
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateAccountScheduleConfig(req, res, next) {
  try {
    const account = await updateAccountScheduleConfig(req.user.id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateAccountDetails(req, res, next) {
  try {
    const account = await updateSocialAccountDetails(req.user.id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { account } });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteAccount(req, res, next) {
  try {
    const result = await deleteSocialAccount(req.user.id, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}
