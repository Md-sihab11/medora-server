
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { AppError } from "../../application/errors/app-error.js";
import { sendResponse } from "../../lib/api-response.js";
import { asyncHandler } from "../../lib/async-handler.js";

import {
  findUserById,
  updateUserProfile,
} from "./user.repository.js";

import { toPublicUser } from "./user.types.js";

export const getMyProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const user = await findUserById(
      new ObjectId(req.currentUser.id)
    );

    if (!user) {
      throw new AppError(404, "User not found");
    }

    sendResponse(res, 200, {
      success: true,
      message: "Profile retrieved successfully",
      data: toPublicUser(user),
    });
  }
);

export const updateMyProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const updatedUser = await updateUserProfile(
      new ObjectId(req.currentUser.id),
      req.body
    );

    if (!updatedUser) {
      throw new AppError(404, "User not found");
    }

    sendResponse(res, 200, {
      success: true,
      message: "Profile updated successfully",
      data: toPublicUser(updatedUser),
    });
  }
);
