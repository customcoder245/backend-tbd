import User from "../models/user.model.js";
import Invitation from "../models/invitation.model.js";
import Assessment from "../models/assessment.model.js";
import Question from "../models/question.model.js";
import SubmittedAssessment from "../models/submittedAssessment.model.js";
import { sendVerificationEmail, sendResetEmail } from "../utils/sendEmail.js";
import jwt from "jsonwebtoken";
import Organization from "../models/organization.model.js";
import { createNotification, notifySuperAdmins } from "../utils/notification.utils.js";
import { getAssessmentCycleStartDate } from "../config/assessment.config.js";

// ================= GET ALL ORGANIZATIONS =================
export const getAllOrganizations = async (req, res) => {
  try {
    const organizations = await Organization.find({}).select("name").lean();
    res.status(200).json({ organizations: organizations.map((org) => org.name) });
  } catch (error) {
    console.error("Error fetching organizations:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
// ================= REGISTER =================
export const register = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const invitationTokenFromUrl = req.query.token;
    const invitationTokenFromCookie = req.cookies.invitationToken;
    const invitationTokenFromHeader =
      req.headers["x-invitation-token"] || req.headers["x-auth-token"];
    const invitationToken =
      invitationTokenFromUrl || invitationTokenFromCookie || invitationTokenFromHeader;

    const query = invitationToken
      ? { $or: [{ token: invitationToken }, { token1: invitationToken }] }
      : { email, used: false };

    const invitation = await Invitation.findOne(query);

    if (!invitation) {
      return res.status(400).json({ message: "You are not invited yet, so you cannot register." });
    }

    // Security check: Match email if invitation is type-specific
    if (invitation.email.toLowerCase() !== email.toLowerCase()) {
      return res.status(400).json({ message: "Registration email does not match invitation." });
    }

    if (invitation.used) {
      return res.status(400).json({ message: "Invitation already used." });
    }

    if (new Date(invitation.expiredAt) < new Date()) {
      return res.status(400).json({ message: "Invitation token expired." });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists." });
    }

    const verificationToken = Math.random().toString(36).substring(2, 15);

    const user = new User({
      email,
      password,
      role: invitation.role,
      orgName: invitation.orgName,
      department: invitation.department,
      invitedBy: invitation.invitedBy || invitation.adminId,
      adminId: invitation.adminId,
      emailVerificationToken: verificationToken,
      emailVerificationExpires: Date.now() + 24 * 60 * 60 * 1000,
      invitationToken: invitationToken
    });

    await user.save();

    const backendUrl = process.env.BACKEND_URL || "";
    if (!backendUrl) {
      console.error(">>> [ERROR]: BACKEND_URL is missing in environment variables.");
    }
    const baseUrl = backendUrl.endsWith("/") ? backendUrl : `${backendUrl}/`;

    const verificationLink = `${baseUrl}auth/verify-email/${verificationToken}`;

    await sendVerificationEmail({ email }, verificationLink);

    res.status(201).json({
      message: "Registration successful. Please verify your email."
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ message: "Registration failed." });
  }
};

// ==================== Verify Email ====================
export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;

    const user = await User.findOne({
      emailVerificationToken: token,
      emailVerificationExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=invalid_token`);
    }

    user.isEmailVerified = true;
    await user.save();

    const isProduction = process.env.NODE_ENV === "production";
    res.cookie("verifyToken", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 15 * 60 * 1000
    });

    const frontendUrl = (process.env.FRONTEND_URL || "").endsWith("/")
      ? (process.env.FRONTEND_URL || "").slice(0, -1)
      : process.env.FRONTEND_URL || "";

    res.redirect(`${frontendUrl}/profile-info?verifyToken=${token}`);
  } catch (error) {
    console.error("Email verification error:", error);
    res.redirect(`${process.env.FRONTEND_URL}/login`);
  }
};

// ==================== Complete Profile ====================
export const completeProfile = async (req, res) => {
  try {
    const tokenFromCookie = req.cookies.verifyToken || req.headers["x-verify-token"];
    let { firstName, lastName, department, titles, orgName } = req.body;

    if (!tokenFromCookie) {
      return res.status(401).json({ message: "Verification session expired." });
    }

    const user = await User.findOne({ emailVerificationToken: tokenFromCookie });

    if (!user) {
      return res.status(400).json({ message: "Invalid token or profile already completed." });
    }

    // Always fetch latest invitation for inheritance
    const invitation = await Invitation.findOne({ email: user.email }).sort({ createdAt: -1 });

    if (user.role === "admin") {
      if (!orgName)
        return res.status(400).json({ message: "Organization name is required for Admins." });

      // Check if another ADMIN already has this organization name
      const existingOrg = await User.findOne({
        orgName: {
          $regex: new RegExp(
            "^" + orgName.trim().replace(new RegExp("[-/\\\\^$*+?.()|[\\]{}]", "g"), "\\$&") + "$",
            "i"
          )
        },
        role: "admin",
        _id: { $ne: user._id }
      });

      if (existingOrg) {
        return res.status(400).json({
          message: "This organization name is already registered. Please choose a different name."
        });
      }

      user.orgName = orgName;
    } else {
      // Inherit from Invitation or Inviter
      if (invitation) {
        user.orgName = invitation.orgName || user.orgName;
        user.adminId = invitation.adminId || user.adminId;
        // Strict Enforcement: If invitation has a department, FORCE IT.
        if (invitation.department) {
          user.department = invitation.department;
          department = invitation.department; // Override any incoming body department
        }
      }

      if (!user.orgName) {
        const inviter = await User.findById(user.invitedBy || user.adminId);
        if (inviter) {
          user.orgName = inviter.orgName;
          user.adminId = inviter.adminId || inviter._id;
        }
      }
    }

    user.firstName = firstName;
    user.lastName = lastName;
    if (department) {
      if (user.role !== "admin") {
        const org = await Organization.findOne({ name: user.orgName });
        if (org && org.departments.length > 0 && !org.departments.includes(department)) {
          return res
            .status(400)
            .json({ message: "Invalid department selected. Please pick from the approved list." });
        }
      }
      user.department = department;
    }
    user.titles = titles;
    user.profileCompleted = true;
    user.profileCompletedAfterRegistration = true; // Secondary flag
    user.emailVerificationToken = null;
    user.emailVerificationExpires = null;

    if (!user.orgName && invitation?.orgName) {
      user.orgName = invitation.orgName;
    }

    await user.save();

    // --- Organization record maintenance ---
    if (user.role === "admin" && user.orgName) {
      try {
        const existingOrg = await Organization.findOne({ name: user.orgName });
        if (!existingOrg) {
          await Organization.create({
            name: user.orgName,
            createdBy: user._id,
            departments: []
          });
          console.log(`Initialized Organization record for: ${user.orgName}`);
        }
      } catch (orgError) {
        console.error(`Error initializing Organization record for ${user.orgName}:`, orgError);
      }
    }

    // --- MULTI-TENANT: Copy Master Question Template for new Admins ---
    if (user.role === "admin" && user.orgName) {
      try {
        const masterQuestions = await Question.find({ orgName: null, isDeleted: false });
        if (masterQuestions.length > 0) {
          const tenantQuestions = masterQuestions.map((mq) => {
            const qObj = mq.toObject();
            delete qObj._id;
            delete qObj.createdAt;
            delete qObj.updatedAt;
            qObj.orgName = user.orgName;
            return qObj;
          });
          await Question.insertMany(tenantQuestions);
          console.log(
            `Cloned ${tenantQuestions.length} master questions for organization: ${user.orgName}`
          );
        }
      } catch (copyError) {
        console.error(`Error cloning master questions for ${user.orgName}:`, copyError);
        // We don't block profile completion if cloning fails, but it's a critical error
      }
    }

    if (invitation) {
      invitation.used = true;
      await invitation.save();

      await createNotification({
        recipient: invitation.invitedBy || invitation.adminId,
        title: "Team Member Joined",
        message: `${user.firstName} ${user.lastName} has accepted your invitation for ${user.orgName} and joined the platform.`,
        type: "success"
      });
    }

    await notifySuperAdmins({
      title: "New User Registered",
      message: `${user.firstName} ${user.lastName} has joined as ${user.role} for ${user.orgName}.`,
      type: "info"
    });

    const isProduction = process.env.NODE_ENV === "production";
    res.clearCookie("verifyToken", {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/"
    });

    res.status(200).json({ message: "Profile completed successfully!" });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "Organization name already exists." });
    }
    res.status(500).json({ message: "Internal server error" });
  }
};

// ==================== GET Current User Session ====================
export const getCurrentUserSession = async (req, res) => {
  try {
    const token = req.cookies.verifyToken || req.headers["x-verify-token"];
    if (!token) {
      return res.status(401).json({ message: "No verification session found" });
    }

    const user = await User.findOne({ emailVerificationToken: token });
    if (!user) {
      return res.status(401).json({ message: "Invalid verification session" });
    }

    let inheritedOrgName = user.orgName || "";
    let inheritedDept = user.department || "";

    const invitation = await Invitation.findOne({ email: user.email }).sort({ createdAt: -1 });

    if (invitation) {
      if (!inheritedOrgName) inheritedOrgName = invitation.orgName || "";
      if (!inheritedDept) inheritedDept = invitation.department || "";
    }

    if (!inheritedOrgName && user.role !== "admin") {
      const inviter = await User.findById(user.invitedBy || user.adminId);
      if (inviter) {
        inheritedOrgName = inviter.orgName;
      }
    }

    const organization = await Organization.findOne({ name: inheritedOrgName })
      .select("departments")
      .lean();

    res.status(200).json({
      email: user.email,
      role: user.role,
      inheritedOrgName: inheritedOrgName,
      department: inheritedDept,
      allowedDepartments: organization?.departments || []
    });
  } catch (error) {
    console.error("getCurrentUserSession error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ================= LOGIN =================
export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // Normalize email (trim whitespace & match case-insensitively)
    const normalizedEmail = String(email).trim();
    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await User.findOne({
      email: { $regex: new RegExp(`^\\s*${escapedEmail}\\s*$`, "i") }
    }).lean();
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.isEmailVerified) {
      return res.status(401).json({ message: "Please verify your email first" });
    }

    if (user.password !== password) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error(">>> [FATAL ERROR]: JWT_SECRET is missing in environment variables.");
      return res.status(500).json({ message: "Server configuration error: JWT_SECRET missing" });
    }

    const accessToken = jwt.sign(
      { userId: user._id, role: user.role, orgName: user.orgName, department: user.department },
      jwtSecret,
      { expiresIn: "24h" }
    );

    const isProduction = process.env.NODE_ENV === "production";
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000,
      path: "/"
    };

    res.cookie("accessToken", accessToken, cookieOptions);

    // --- OPTIMIZED ASSESSMENT STATUS CHECK ---
    let assessmentStatus = "NONE";
    const rolesWithAssessment = ["employee", "leader", "manager"];

    if (rolesWithAssessment.includes(user.role?.toLowerCase())) {
      // Check both Live (Assessment) and Finalized (SubmittedAssessment)
      const [liveAssessment, submittedAssessment] = await Promise.all([
        Assessment.findOne({ userId: user._id, isCompleted: true })
          .select("submittedAt")
          .sort({ submittedAt: -1 })
          .lean(),
        SubmittedAssessment.findOne({ userId: user._id })
          .select("submittedAt")
          .sort({ submittedAt: -1 })
          .lean()
      ]);

      const latestCompleted =
        submittedAssessment?.submittedAt > liveAssessment?.submittedAt
          ? submittedAssessment
          : liveAssessment || submittedAssessment;

      if (!latestCompleted) {
        assessmentStatus = "PENDING";
      } else {
        const cycleStart = getAssessmentCycleStartDate();
        assessmentStatus = latestCompleted.submittedAt < cycleStart ? "DUE" : "COMPLETED";
      }
    }

    res.status(200).json({
      message: "Login successful",
      user: {
        _id: user._id,
        email: user.email,
        role: user.role,
        orgName: user.orgName,
        department: user.department || "",
        profileCompleted: user.profileCompleted,
        emailVerificationToken: user.emailVerificationToken
      },
      accessToken,
      assessmentStatus
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Login failed", error: error.message });
  }
};

// ================= FORGOT PASSWORD =================
export const forgotPassword = async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email });

    if (!user) {
      return res.json({ message: "If exists, email sent" });
    }

    const token = Math.random().toString(36).substring(2, 15);

    user.resetPasswordToken = token;
    user.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
    await user.save();

    const baseUrl = process.env.BACKEND_URL.endsWith("/")
      ? process.env.BACKEND_URL
      : `${process.env.BACKEND_URL}/`;

    const link = `${baseUrl}auth/reset-password/${token}`;
    await sendResetEmail(user.email, link);

    res.json({ message: "If exists, email sent" });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ================= RESET PASSWORD REDIRECT =================
export const resetPasswordRedirect = async (req, res) => {
  try {
    const { token } = req.params;

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL}/login`);
    }

    res.setHeader("Cache-Control", "no-store");

    const isProduction = process.env.NODE_ENV === "production";
    res.cookie("resetToken", token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      maxAge: 15 * 60 * 1000
    });

    const frontendUrl = process.env.FRONTEND_URL.endsWith("/")
      ? process.env.FRONTEND_URL.slice(0, -1)
      : process.env.FRONTEND_URL;

    res.redirect(`${frontendUrl}/new-password`);
  } catch (error) {
    console.error("Reset password redirect error:", error);
    res.redirect(`${process.env.FRONTEND_URL}/login`);
  }
};

// ================= RESET PASSWORD =================
export const resetPassword = async (req, res) => {
  try {
    const token = req.cookies.resetToken;
    const { password } = req.body;

    if (!token) {
      return res.status(400).json({ message: "Reset token expired" });
    }

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() }
    });

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired token" });
    }

    user.password = password;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();

    res.clearCookie("resetToken");
    res.json({ message: "Password reset successful" });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ================= CHANGE PASSWORD =================
export const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword, confirmPassword } = req.body;
    const userId = req.user.userId;

    if (!oldPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ message: "All fields are required" });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: "New passwords do not match" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.password !== oldPassword) {
      return res.status(400).json({ message: "Incorrect current password" });
    }

    if (user.password === newPassword) {
      return res
        .status(400)
        .json({ message: "New password cannot be the same as current password" });
    }

    user.password = newPassword;
    await user.save();

    res.status(200).json({ message: "Password updated successfully" });
  } catch (error) {
    console.error("Change password error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

// ================= LOGOUT =================
export const logout = async (req, res) => {
  try {
    const isProduction = process.env.NODE_ENV === "production";
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax",
      path: "/"
    };

    res.clearCookie("accessToken", cookieOptions);
    res.clearCookie("user", cookieOptions);
    res.clearCookie("verifyToken", cookieOptions);
    res.clearCookie("resetToken", cookieOptions);

    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");

    return res.status(200).json({
      message: "Logged out successfully"
    });
  } catch {
    return res.status(500).json({
      message: "Logout failed"
    });
  }
};

// ==================== GET ORGANIZATION MEMBERS (SuperAdmin) ====================
export const getOrganizationMembers = async (req, res) => {
  try {
    const { name: orgName } = req.params;

    if (!orgName) {
      return res.status(400).json({ message: "Organization name is required." });
    }

    // 1. Fetch organization details (meta info)
    const organization = await Organization.findOne({ name: orgName }).lean();

    // 2. Fetch all registered users for this org
    let userQuery = { orgName };
    if (orgName === "Unnamed Org" || orgName === "Pending Setup") {
      userQuery = { role: "admin", orgName: { $in: [null, "", "Unnamed Org", "Pending Setup"] } };
    }

    const registeredUsers = await User.find(userQuery)
      .select("firstName lastName email role department createdAt profileCompleted")
      .lean();

    // 3. Fetch assessments from both Live/In-progress and Submitted collections (trim to be safe)
    const escapedName = orgName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const orgRegex = new RegExp(`^\\s*${escapedName}\\s*$`, "i");

    const [liveAssessments, submittedAssessments] = await Promise.all([
      Assessment.find({ orgName: orgRegex, isDeleted: { $ne: true } })
        .select("employeeEmail isCompleted _id submittedAt userDetails")
        .lean(),
      SubmittedAssessment.find({ "userDetails.orgName": orgRegex, isDeleted: { $ne: true } })
        .select("userDetails assessmentId _id submittedAt scores.overall createdAt")
        .lean()
    ]);

    // Debug logs removed

    // Create a map of latest assessment for each user/email
    const latestAssessments = new Map();

    // Map live assessments first (can be overwritten by submitted if more recent/relevant)
    liveAssessments.forEach((ass) => {
      const email = ass.employeeEmail?.trim().toLowerCase();
      if (!email) return;
      latestAssessments.set(email, {
        id: ass._id,
        status: ass.isCompleted ? "Completed" : "In Progress",
        date: ass.submittedAt || ass.createdAt,
        userDetails: ass.userDetails
      });
    });

    // Submitted assessments represent final "Completed" state
    submittedAssessments.forEach((ass) => {
      const email = ass.userDetails?.email?.trim().toLowerCase();
      if (!email) return;
      const existing = latestAssessments.get(email);
      // Always prefer SubmittedAssessment as it's the final report
      if (!existing || existing.status !== "Completed") {
        latestAssessments.set(email, {
          id: ass._id,
          status: "Completed",
          date: ass.submittedAt,
          score: ass.scores?.overall || 0,
          userDetails: ass.userDetails, // Store for potential ghost members
          createdAt: ass.createdAt
        });
      }
    });

    // Debug log removed

    // Mapping registered users
    const activeMembers = registeredUsers.map((u) => {
      const assessment = latestAssessments.get(u.email.toLowerCase());
      const assDetails = assessment?.userDetails || {};

      const fName =
        assDetails.firstName && assDetails.firstName !== "-"
          ? assDetails.firstName
          : u.firstName && u.firstName !== "-"
            ? u.firstName
            : "";
      const lName = assDetails.lastName || u.lastName || "";

      return {
        _id: u._id,
        firstName: fName || lName ? fName : u.email,
        lastName: fName || lName ? lName : "",
        email: u.email,
        role: u.role,
        department:
          assDetails.department && assDetails.department !== "-"
            ? assDetails.department
            : u.department && u.department !== "-"
              ? u.department
              : "-",
        createdAt: u.createdAt,
        status: "Accept",
        assessmentStatus: assessment?.status || "Not Started",
        lastAssessmentId: assessment?.status === "Completed" ? assessment.id : null,
        score: assessment?.score || null,
        submittedAt: assessment?.date || null
      };
    });

    // 4. Fetch all pending/expired invitations for this org
    const registeredEmails = new Set(registeredUsers.map((u) => u.email.toLowerCase()));

    let invitationQuery = { orgName, used: false };
    if (orgName === "Pending Setup" || orgName === "Unnamed Org") {
      invitationQuery = {
        role: "admin",
        used: false,
        orgName: { $in: [null, "", "Pending Setup", "Unnamed Org"] }
      };
    }

    const invitations = await Invitation.find(invitationQuery).lean();

    const pendingMembers = invitations
      .filter((inv) => !registeredEmails.has(inv.email.toLowerCase()))
      .map((inv) => {
        const assessment = latestAssessments.get(inv.email.toLowerCase());
        const assDetails = assessment?.userDetails || {};

        const fName =
          assDetails.firstName && assDetails.firstName !== "-"
            ? assDetails.firstName
            : inv.name && inv.name !== "-"
              ? inv.name
              : "";
        const lName = assDetails.lastName || "";

        return {
          _id: inv._id,
          firstName: fName || lName ? fName : inv.email,
          lastName: fName || lName ? lName : "",
          email: inv.email,
          role: inv.role,
          department:
            assDetails.department && assDetails.department !== "-"
              ? assDetails.department
              : inv.department && inv.department !== "-"
                ? inv.department
                : "-",
          createdAt: inv.createdAt,
          status: new Date(inv.expiredAt) < new Date() ? "Expire" : "Pending",
          assessmentStatus: assessment?.status || "Not Started",
          lastAssessmentId: assessment?.status === "Completed" ? assessment.id : null,
          score: assessment?.score || null,
          submittedAt: assessment?.date || null
        };
      });

    const allMembers = [...activeMembers, ...pendingMembers];

    // 5. Catch any "ghost" members who submitted an assessment but don't have a user/invitation
    const handledEmails = new Set(allMembers.map((m) => m.email.toLowerCase()));

    latestAssessments.forEach((data, email) => {
      if (data.status === "Completed" && !handledEmails.has(email)) {
        const details = data.userDetails || {};
        const fName = details.firstName && details.firstName !== "-" ? details.firstName : "";
        const lName = details.lastName || "";

        // Debug log removed

        allMembers.push({
          _id: data.id,
          firstName: fName || lName ? fName : details.email || email, // Fallback to email if no name at all
          lastName: fName || lName ? lName : "",
          email: details.email || email,
          role: details.role || "employee",
          department: details.department && details.department !== "-" ? details.department : "-",
          createdAt: data.createdAt || data.date,
          status: "Accept", // They finished, so treat as accepted/active
          assessmentStatus: "Completed",
          lastAssessmentId: data.id,
          score: data.score || null,
          submittedAt: data.date || null
        });
        handledEmails.add(email);
      }
    });

    // Debug log removed

    res.status(200).json({
      details: {
        orgName: orgName,
        createdAt: organization?.createdAt || "-",
        status: organization ? "Active" : "Pending Setup",
        totalTeamMember: allMembers.length
      },
      members: allMembers
    });
  } catch (error) {
    console.error("getOrganizationMembers error:", error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getOrganizationFilters = async (req, res) => {
  try {
    const { name: orgName } = req.params;
    if (!orgName) {
      return res.status(400).json({ message: "Organization name is required." });
    }

    const isSuperAdmin = req.user.role?.toLowerCase() === "superadmin";
    if (!isSuperAdmin && req.user.orgName !== orgName) {
      return res
        .status(403)
        .json({ message: "Access denied. You can only view your own organization's data." });
    }

    // --- REUSE LOGIC FROM getOrganizationMembers FOR CONSISTENCY ---
    const orgRegex = new RegExp(`^${orgName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

    let userQuery = { orgName: orgRegex };
    let inviteQuery = { orgName: orgRegex, used: false };
    let assessmentQuery = { "userDetails.orgName": orgRegex };
    let orgQuery = { name: orgRegex };

    if (orgName === "Pending Setup" || orgName === "Unnamed Org") {
      const missingOrgNames = [null, "", "Pending Setup", "Unnamed Org"];
      userQuery = { role: "admin", orgName: { $in: missingOrgNames } };
      inviteQuery = { role: "admin", used: false, orgName: { $in: missingOrgNames } };
      assessmentQuery = {
        "userDetails.role": "admin",
        "userDetails.orgName": { $in: missingOrgNames }
      };
      orgQuery = { name: { $in: missingOrgNames } };
    }

    // 1. Fetch data in parallel
    const [users, invitations, assessments, organization] = await Promise.all([
      User.find(userQuery).select("_id firstName lastName email role department").lean(),
      Invitation.find(inviteQuery).select("email role department").lean(),
      SubmittedAssessment.find(assessmentQuery)
        .select(
          "userDetails.email userDetails.firstName userDetails.lastName userDetails.role userDetails.department userId"
        )
        .lean(),
      Organization.findOne(orgQuery).select("departments").lean()
    ]);

    const membersMap = new Map();

    // 2. Process Registered Users
    users.forEach((u) => {
      membersMap.set(u.email.toLowerCase(), {
        _id: u._id,
        name: `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email,
        email: u.email,
        role: u.role,
        department: u.department
      });
    });

    // 3. Process Pending Invitations
    invitations.forEach((i) => {
      const emailLower = i.email.toLowerCase();
      if (!membersMap.has(emailLower)) {
        membersMap.set(emailLower, {
          _id: `pending_${i.email}`, // Placeholder ID
          name: i.email,
          email: i.email,
          role: i.role,
          department: i.department
        });
      }
    });

    // 4. Process Assessment Submissions (Catch Guests)
    assessments.forEach((a) => {
      const email = a.userDetails?.email;
      if (!email) return;
      const emailLower = email.toLowerCase();

      if (!membersMap.has(emailLower)) {
        membersMap.set(emailLower, {
          _id: a.userId || `guest_${email}`,
          name: `${a.userDetails.firstName || ""} ${a.userDetails.lastName || ""}`.trim() || email,
          email: email,
          role: a.userDetails.role || "employee",
          department: a.userDetails.department
        });
      }
    });

    // 5. Gather unique departments and roles from all sources for fallback completeness
    const allDepts = new Set(organization?.departments || []);
    const allRoles = new Set();

    Array.from(membersMap.values()).forEach((m) => {
      if (m.department && m.department !== "-" && m.department.trim() !== "") {
        allDepts.add(m.department);
      }
      if (m.role && m.role !== "-" && m.role.trim() !== "") {
        allRoles.add(m.role);
      }
    });

    res.status(200).json({
      members: Array.from(membersMap.values()),
      departments: Array.from(allDepts).sort(),
      roles: Array.from(allRoles).sort()
    });
  } catch (error) {
    console.error("getOrganizationFilters error:", error);
    res.status(500).json({ message: "Server error" });
  }
};
