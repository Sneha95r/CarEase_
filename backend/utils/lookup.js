const mongoose = require('mongoose');

function isValidObjectId(value) {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

async function findByIdOrCode(Model, idOrCode, codeField) {
  if (!idOrCode) return null;
  if (isValidObjectId(idOrCode)) {
    const byId = await Model.findById(idOrCode);
    if (byId) return byId;
  }
  return Model.findOne({ [codeField]: idOrCode });
}

function generateCode(prefix) {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Date.now().toString().slice(-3);
  return `${prefix}-${num}${suffix}`;
}

module.exports = {
  isValidObjectId,
  findByIdOrCode,
  generateCode
};
