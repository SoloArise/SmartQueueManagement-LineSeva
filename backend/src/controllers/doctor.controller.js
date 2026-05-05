import { z } from "zod";
import * as doctorService from "../services/doctor.service.js";

const createDoctorSchema = z.object({
  name: z.string().min(2).max(120),
  specialization: z.string().min(2).max(120),
  maxAppointmentsPerDay: z.number().int().positive().max(500),
});

export async function listDoctorsHandler(req, res, next) {
  try {
    const doctors = await doctorService.listDoctors(req.params.orgId);
    res.json({ doctors, notification: "Doctor roster reflects live booking counts from MongoDB." });
  } catch (error) {
    const msg = error?.message || "";
    if (msg.includes("MONGODB_URI") || msg.includes("Mongo")) {
      return res.status(200).json({
        doctors: [],
        notification: "MongoDB is not configured — add doctors after setting MONGODB_URI.",
      });
    }
    next(error);
  }
}

export async function createDoctorHandler(req, res, next) {
  try {
    const payload = createDoctorSchema.parse(req.body);
    const doctor = await doctorService.createDoctor({
      orgId: req.params.orgId,
      ...payload,
    });
    res.status(201).json(doctor);
  } catch (error) {
    next(error);
  }
}
