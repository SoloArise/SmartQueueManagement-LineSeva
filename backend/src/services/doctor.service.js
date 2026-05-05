import { nanoid } from "nanoid";
import { getDb } from "../utils/mongo.js";

function mapDoctor(doc) {
  if (!doc) return null;
  const max = doc.max_appointments_per_day ?? 0;
  const cur = doc.current_appointments ?? 0;
  const slotsRemaining = Math.max(0, max - cur);
  const manualOff = doc.is_available === false;
  const atDailyCap = max > 0 && cur >= max;
  const fullyBooked = atDailyCap || manualOff;
  return {
    id: doc.id,
    orgId: doc.org_id,
    name: doc.name,
    specialization: doc.specialization,
    maxAppointmentsPerDay: max,
    currentAppointments: cur,
    isAvailable: !fullyBooked,
    slotsRemaining,
    fullyBooked,
  };
}

export async function listDoctors(orgId) {
  const db = await getDb();
  const rows = await db.collection("doctors").find({ org_id: orgId }).sort({ name: 1 }).toArray();
  return rows.map(mapDoctor);
}

export async function createDoctor({ orgId, name, specialization, maxAppointmentsPerDay }) {
  const db = await getDb();
  const doc = {
    id: nanoid(),
    org_id: orgId,
    name: name.trim(),
    specialization: specialization.trim(),
    max_appointments_per_day: maxAppointmentsPerDay,
    current_appointments: 0,
    is_available: true,
    created_at: new Date(),
  };
  await db.collection("doctors").insertOne(doc);
  return mapDoctor(doc);
}

/**
 * Validates doctor exists and is selectable for a new booking (healthcare).
 */
export async function validateDoctorSelectable(orgId, doctorId) {
  const db = await getDb();
  const doctor = await db.collection("doctors").findOne({ id: doctorId, org_id: orgId });
  if (!doctor) {
    throw new Error("Doctor not found");
  }
  if (!doctor.is_available) {
    throw new Error("Doctor Not Available");
  }
  if (doctor.current_appointments >= doctor.max_appointments_per_day) {
    throw new Error("Doctor has reached the daily appointment limit");
  }
  return doctor;
}

export async function suggestAvailableDoctors(orgId, excludeDoctorId) {
  const db = await getDb();
  const rows = await db
    .collection("doctors")
    .find({
      org_id: orgId,
      is_available: true,
      ...(excludeDoctorId ? { id: { $ne: excludeDoctorId } } : {}),
      $expr: { $lt: ["$current_appointments", "$max_appointments_per_day"] },
    })
    .limit(8)
    .toArray();
  return rows.map(mapDoctor);
}

/**
 * Atomically increments bookings; marks doctor unavailable when the daily cap is hit.
 */
export async function incrementDoctorAppointment(orgId, doctorId) {
  const db = await getDb();
  const result = await db.collection("doctors").updateOne(
    {
      id: doctorId,
      org_id: orgId,
      is_available: true,
      $expr: { $lt: ["$current_appointments", "$max_appointments_per_day"] },
    },
    { $inc: { current_appointments: 1 } },
  );

  if (result.matchedCount === 0) {
    const suggestions = await suggestAvailableDoctors(orgId, doctorId);
    const hint =
      suggestions.length > 0
        ? ` Available doctors: ${suggestions.map((d) => d.name).join(", ")}.`
        : "";
    throw new Error(`Unable to book this doctor — availability changed.${hint}`);
  }

  const doctor = await db.collection("doctors").findOne({ id: doctorId, org_id: orgId });
  if (doctor.current_appointments >= doctor.max_appointments_per_day) {
    await db.collection("doctors").updateOne({ id: doctorId, org_id: orgId }, { $set: { is_available: false } });
    doctor.is_available = false;
  }
  return doctor;
}

/** Called when a token completes or is cancelled before service. */
export async function releaseDoctorSlot(orgId, doctorId) {
  if (!doctorId) return;
  const db = await getDb();
  await db.collection("doctors").updateOne(
    { id: doctorId, org_id: orgId },
    { $inc: { current_appointments: -1 }, $set: { is_available: true } },
  );
  await db.collection("doctors").updateOne(
    { id: doctorId, org_id: orgId, current_appointments: { $lt: 0 } },
    { $set: { current_appointments: 0 } },
  );
}
