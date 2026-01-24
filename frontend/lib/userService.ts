import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileResponse extends UserProfile {
  token: string | null; // New token if username was changed
}

export interface UpdateProfileRequest {
  username?: string;
  avatarUrl?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

class UserServiceClass {
  private getAuthHeader(token: string) {
    return { Authorization: `Bearer ${token}` };
  }

  async getProfile(token: string): Promise<UserProfile> {
    const response = await axios.get<UserProfile>(`${API_URL}/user/profile`, {
      headers: this.getAuthHeader(token),
    });
    return response.data;
  }

  async updateProfile(token: string, data: UpdateProfileRequest): Promise<UpdateProfileResponse> {
    const response = await axios.put<UpdateProfileResponse>(`${API_URL}/user/profile`, data, {
      headers: this.getAuthHeader(token),
    });
    return response.data;
  }

  async changePassword(token: string, data: ChangePasswordRequest): Promise<void> {
    await axios.post(`${API_URL}/user/change-password`, data, {
      headers: this.getAuthHeader(token),
    });
  }

  async logoutAllDevices(token: string): Promise<void> {
    await axios.post(`${API_URL}/user/logout-all`, {}, {
      headers: this.getAuthHeader(token),
    });
  }

  async deleteAccount(token: string, password: string): Promise<void> {
    await axios.delete(`${API_URL}/user/account`, {
      headers: this.getAuthHeader(token),
      data: { password },
    });
  }
}

export const userService = new UserServiceClass();
