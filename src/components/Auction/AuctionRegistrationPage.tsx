import React, { useState } from "react";
import { Form, Input, Button, Typography, Result, Select, message, Alert, Divider, Space, Upload, Image } from "antd";
import { useParams } from "react-router-dom";
import { CheckCircleOutlined, UserOutlined, ThunderboltOutlined, FireOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import { useGetAuctionSessionQuery, useRegisterForAuctionMutation, useQuickRegisterForAuctionMutation } from "../../state/features/auction/auctionSlice";
import { AuctionRegistrationRequest } from "../../state/features/auction/auctionTypes";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { uploadImageToStorage } from "../../utils/fileStorage";
import { FormCard, StatusPill, GoldDivider, ac } from "./AuctionAtoms";

const { Title, Text, Paragraph } = Typography;

const AuctionRegistrationPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [form] = Form.useForm();
  const [registered, setRegistered] = useState(false);
  const [profileUploading, setProfileUploading] = useState(false);
  const [profilePreview, setProfilePreview] = useState<string>();
  const [register, { isLoading }] = useRegisterForAuctionMutation();
  const [quickRegister, { isLoading: isQuickLoading }] = useQuickRegisterForAuctionMutation();
  const loginInfo = useSelector(selectLoginInfo);
  const isLoggedIn = !!loginInfo?.token;
  const { data: session } = useGetAuctionSessionQuery(Number(tournamentId), { skip: !tournamentId });
  const isRegistrationClosed = session?.status === "COMPLETED";

  const onFinish = async (values: any) => {
    try {
      const request: AuctionRegistrationRequest = {
        ...values,
        tournamentId: Number(tournamentId),
      };
      await register(request).unwrap();
      setRegistered(true);
      message.success("Registration submitted successfully!");
    } catch (err: any) {
      message.error(err?.data?.message || "Registration failed");
    }
  };

  const handleQuickRegister = async () => {
    try {
      await quickRegister(Number(tournamentId)).unwrap();
      setRegistered(true);
      message.success("You have been registered for the auction!");
    } catch (err: any) {
      message.error(err?.data?.message || "Registration failed");
    }
  };

  const handleProfilePhotoUpload = async (file: File) => {
    try {
      setProfileUploading(true);
      const key = await uploadImageToStorage(file, "auction-outside-profiles");
      form.setFieldValue("profilePhoto", key);
      setProfilePreview(URL.createObjectURL(file));
      message.success("Profile photo uploaded");
    } catch (error: any) {
      message.error(error?.message || "Profile photo upload failed");
    } finally {
      setProfileUploading(false);
    }

    return false;
  };

  if (registered) {
    return (
      <div style={{ maxWidth: 600, margin: "40px auto", padding: "0 12px" }}>
        <FormCard>
          <Result
            status="success"
            title="You're In!"
            subTitle={isLoggedIn
              ? "You have been successfully registered for this auction. You'll be added to the player pool and teams will bid for you during the live auction!"
              : "Your registration is pending admin approval. Once approved, you will receive a player account and can participate in the auction."
            }
            extra={
              !isLoggedIn && (
                <Alert
                  type="info"
                  message="What happens next?"
                  description={
                    <ul style={{ paddingLeft: 16, margin: 0, textAlign: "left" }}>
                      <li>Admin will review and approve your registration</li>
                      <li>Upon approval, a player account is created for you automatically</li>
                      <li>You can log in with your email and default password: <Text code>Bjit@123</Text></li>
                      <li>You'll be added to the auction player pool</li>
                      <li>Teams will bid for you during the live auction!</li>
                    </ul>
                  }
                />
              )
            }
          />
        </FormCard>
      </div>
    );
  }

  // === LOGGED IN USER: Simple one-click registration ===
  if (isLoggedIn) {
    return (
      <div style={{ maxWidth: 520, margin: "40px auto", padding: "0 12px" }}>
        <FormCard bodyStyle={{ textAlign: "center", padding: 28 }}>
          <Space direction="vertical" size="large" style={{ width: "100%" }}>
            <div
              style={{
                width: 68,
                height: 68,
                borderRadius: "50%",
                margin: "0 auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(198,161,91,0.14)",
                border: `1px solid ${ac.panelBorder}`,
              }}
            >
              <UserOutlined style={{ fontSize: 32, color: ac.gold }} />
            </div>
            <div>
              <Title level={3} style={{ margin: 0 }}>Join Auction</Title>
              {session?.status && (
                <div style={{ marginTop: 8 }}>
                  <StatusPill status={session.status} />
                </div>
              )}
            </div>
            <Paragraph style={{ margin: 0 }}>
              Hi <Text strong>{loginInfo.username || loginInfo.email}</Text>! Ready to be part of the player auction for this tournament?
            </Paragraph>
            <Alert
              type="success"
              showIcon
              icon={<CheckCircleOutlined />}
              message="Your profile data will be used automatically"
              description="No need to fill any form — your name, email, employee ID and position are already on file."
              style={{ textAlign: "left" }}
            />
            {isRegistrationClosed && (
              <Alert
                type="warning"
                showIcon
                message="Auction registration is closed"
                description="This tournament auction is already completed, so new registrations are not accepted."
                style={{ textAlign: "left" }}
              />
            )}
            <Button
              type="primary"
              size="large"
              block
              icon={<ThunderboltOutlined />}
              loading={isQuickLoading}
              onClick={handleQuickRegister}
              disabled={isRegistrationClosed}
              style={{ height: 50, fontSize: 16 }}
            >
              Register Me for This Auction
            </Button>
            <Text type="secondary">You will be instantly approved and added to the auction pool.</Text>
          </Space>
        </FormCard>
      </div>
    );
  }

  // === NOT LOGGED IN: Full form for outside players ===
  return (
    <div style={{ maxWidth: 620, margin: "40px auto", padding: "0 12px" }}>
      <FormCard>
        <Title level={3} style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <FireOutlined style={{ color: ac.gold }} />
          Player Auction Registration
        </Title>
        <Paragraph type="secondary" style={{ marginTop: 6 }}>
          Register yourself to be part of the player auction for Tournament #{tournamentId}.
          After admin approval, teams will bid for you during the live auction.
        </Paragraph>
        <GoldDivider style={{ margin: "12px 0 16px" }} />

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="How it works"
          description="Fill out this form → Admin approves → You get a player account → Teams bid for you in the live auction"
        />

        {isRegistrationClosed && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="Auction registration is closed"
            description="This tournament auction is already completed, so new registrations are not accepted."
          />
        )}

        <Divider />

        <Form form={form} layout="vertical" onFinish={onFinish}>
          <Form.Item name="name" label="Full Name" rules={[{ required: true, message: "Please enter your full name" }]}>
            <Input placeholder="e.g. Md. Rakib Hasan" />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: "email", message: "Please enter a valid email" }]}>
            <Input placeholder="your.email@example.com" />
          </Form.Item>
          <Form.Item name="employeeId" label="Employee ID" rules={[{ required: true, message: "Please enter your employee ID" }]}>
            <Input placeholder="e.g. BJIT-1234" />
          </Form.Item>
          <Form.Item name="skypeId" label="MS Teams ID" rules={[{ required: true, message: "Please enter your MS Teams ID" }]}>
            <Input placeholder="e.g. your.name@bjitgroup.com" />
          </Form.Item>
          <Form.Item name="mobileNo" label="Phone (Optional)">
            <Input placeholder="e.g. +880 1XXXXXXXXX" />
          </Form.Item>
          <Form.Item name="playingPosition" label="Preferred Playing Position" rules={[{ required: true, message: "Please select your position" }]}>
            <Select placeholder="Select your preferred position">
              <Select.Option value="GOALKEEPER">🧤 Goalkeeper</Select.Option>
              <Select.Option value="RIGHT_BACK">🛡️ Right Back</Select.Option>
              <Select.Option value="LEFT_BACK">🛡️ Left Back</Select.Option>
              <Select.Option value="CENTER_BACK_1">🛡️ Center Back</Select.Option>
              <Select.Option value="DEFENSIVE_MIDFIELD">⚡ Defensive Midfield</Select.Option>
              <Select.Option value="CENTRAL_MIDFIELD">⚡ Central Midfield</Select.Option>
              <Select.Option value="ATTACKING_MIDFIELD">⚡ Attacking Midfield</Select.Option>
              <Select.Option value="RIGHT_WING_FORWARD">⚽ Right Wing/Forward</Select.Option>
              <Select.Option value="LEFT_WING_FORWARD">⚽ Left Wing/Forward</Select.Option>
              <Select.Option value="STRIKER">⚽ Striker</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="availabilityStatus" label="Availability">
            <Select placeholder="Are you fully available?" defaultValue="AVAILABLE">
              <Select.Option value="AVAILABLE">✅ Fully Available</Select.Option>
              <Select.Option value="PARTIALLY_AVAILABLE">⚠️ Partially Available</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="previousExperience" label="Previous Experience (Optional)">
            <Input.TextArea rows={3} placeholder="Any previous cricket/football experience..." />
          </Form.Item>
          <Form.Item label="Profile Photo (Optional)">
            <Space direction="vertical" style={{ width: "100%" }}>
              <Upload
                accept="image/*"
                showUploadList={false}
                beforeUpload={handleProfilePhotoUpload}
                disabled={profileUploading}
              >
                <Button loading={profileUploading}>Upload Profile Photo</Button>
              </Upload>
              {profilePreview && (
                <Image
                  src={profilePreview}
                  alt="Profile preview"
                  width={96}
                  height={96}
                  style={{ objectFit: "cover", borderRadius: 8 }}
                />
              )}
              {!profilePreview && form.getFieldValue("profilePhoto") && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Stored key: {form.getFieldValue("profilePhoto")}
                </Text>
              )}
            </Space>
          </Form.Item>
          <Form.Item name="profilePhoto" hidden>
            <Input />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" loading={isLoading} block size="large" disabled={isRegistrationClosed}>
              Submit Registration
            </Button>
          </Form.Item>
        </Form>
      </FormCard>
    </div>
  );
};

export default AuctionRegistrationPage;
