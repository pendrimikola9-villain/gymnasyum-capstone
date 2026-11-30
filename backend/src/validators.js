const Joi = require('joi');

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(4).required(),
});

const createTemplateSchema = Joi.object({
  category_id: Joi.number().integer().required(),
  title: Joi.string().min(3).max(150).required(),
  estimated_duration_minutes: Joi.number().integer().min(5).max(480).default(30),
  items: Joi.array().items(Joi.string().min(2).required()).min(1).required(),
});

const createTaskSchema = Joi.object({
  template_id: Joi.number().integer().required(),
  assigned_to: Joi.number().integer().required(),
  title: Joi.string().min(3).max(150).required(),
  scheduled_start: Joi.date().iso().required(),
  due_at: Joi.date().iso().greater(Joi.ref('scheduled_start')).required(),
});

const updateStatusSchema = Joi.object({
  status: Joi.string().valid('pending', 'in_progress', 'completed').required(),
  proof_photo_url: Joi.string().allow('', null).optional(),
});

module.exports = {
  loginSchema,
  createTemplateSchema,
  createTaskSchema,
  updateStatusSchema,
};