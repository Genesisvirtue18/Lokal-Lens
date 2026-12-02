import { ContactMessage } from '../models/ContactMessage.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const paging = (page, limit, totalItems) => ({ page, limit, totalItems, totalPages: Math.max(1, Math.ceil(totalItems / limit)), hasNextPage: page * limit < totalItems, hasPreviousPage: page > 1 });
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_OPEN_PER_EMAIL = 5;

// Anyone can write to us from the Contact page. A hidden field that only robots fill in makes the message vanish quietly,
// and one address cannot leave more than a few unanswered messages.
export const createMessage = () => async (req, res, next) => { try {
  const { name, email, phone, topic, message, website } = req.validated.body;
  if (website) return sendSuccess(res, 'Thanks. We will get back to you soon.', {}, 201);
  if (await ContactMessage.countDocuments({ email: email.toLowerCase(), status: 'open' }) >= MAX_OPEN_PER_EMAIL) throw new AppError('You have sent a few messages already. We will reply to them first.', 429);
  await ContactMessage.create({ name, email, ...(phone ? { phone } : {}), topic: topic || 'other', message, ...(req.user?.id ? { user: req.user.id } : {}) });
  sendSuccess(res, 'Thanks. We will get back to you soon.', {}, 201);
} catch (error) { next(error); } };

export const listMessages = () => async (req, res, next) => { try {
  const { page, limit, status, search } = req.validated.query;
  const filter = status === 'all' ? {} : { status: status || 'open' };
  if (search) { const pattern = new RegExp(escapeRegex(search), 'i'); filter.$or = [{ name: pattern }, { email: pattern }, { message: pattern }]; }
  const [items, totalItems] = await Promise.all([
    ContactMessage.find(filter).populate('handledBy', 'name').sort('-createdAt').skip((page - 1) * limit).limit(limit).lean(),
    ContactMessage.countDocuments(filter),
  ]);
  sendSuccess(res, 'Contact messages retrieved', { items, pagination: paging(page, limit, totalItems) });
} catch (error) { next(error); } };

export const updateMessage = () => async (req, res, next) => { try {
  const message = await ContactMessage.findById(req.params.id);
  if (!message) throw new AppError('Message not found', 404);
  const { status } = req.validated.body;
  message.status = status;
  if (status === 'done') { message.handledBy = req.user.id; message.handledAt = new Date(); } else { message.handledBy = undefined; message.handledAt = undefined; }
  await message.save();
  sendSuccess(res, status === 'done' ? 'Marked as done' : 'Moved back to open', {});
} catch (error) { next(error); } };

export const countOpenMessages = () => ContactMessage.countDocuments({ status: 'open' });
