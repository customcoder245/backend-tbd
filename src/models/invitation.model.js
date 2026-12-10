import mongoose, { Schema } from "mongoose";

const invitationSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    role: {
      type: String,
      enum: ["admin", "leader", "manager", "employee"],
      required: true
    },
    token: { type: String, required: true, unique: true },
    token1: { type: String, unique: true },
    orgName: { type: String },
    department: { type: String },
    adminId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    invitedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    expiredAt: {
      type: Date,
      required: true
    },
    used: {
      type: Boolean,
      default: false
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
  },
  {
    timestamps: true
  }
);

invitationSchema.index({ orgName: 1 });
invitationSchema.index({ email: 1 });
invitationSchema.index({ orgName: 1, role: 1 });
invitationSchema.index({ email: 1, used: 1 });
invitationSchema.index({ invitedBy: 1 });

const Invitation = mongoose.model("Invitation", invitationSchema);
export default Invitation;
