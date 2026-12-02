import mongoose from 'mongoose';

// A message sent from the public Contact page. It waits in the admin panel (Contact messages) until our team has dealt with it.
const contactMessageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 20 },
  topic: { type: String, enum: ['listing', 'business', 'report', 'feedback', 'other'], default: 'other' },
  message: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: ['open', 'done'], default: 'open', index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // set when the sender was signed in
  handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  handledAt: Date,
}, { timestamps: true });
contactMessageSchema.index({ status: 1, createdAt: -1 });

export const ContactMessage = mongoose.model('ContactMessage', contactMessageSchema);
