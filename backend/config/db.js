const mongoose = require('mongoose');
const env = require('./env');

let replicaSetSupported = false;

async function connectDB() {
  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(env.mongoUri);

  try {
    const admin = conn.connection.db.admin();
    const status = await admin.command({ hello: 1 });
    replicaSetSupported = Boolean(status.setName);
  } catch {
    replicaSetSupported = false;
  }

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name} (replicaSet=${replicaSetSupported})`);
  return conn;
}

function isReplicaSet() {
  return replicaSetSupported;
}

async function runWithTransaction(workFn) {
  if (!replicaSetSupported) {
    return workFn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { connectDB, isReplicaSet, runWithTransaction };
