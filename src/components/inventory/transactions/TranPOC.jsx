"use client";

import { useEffect, useState } from "react";

import { isValidPhoneNumber } from "libphonenumber-js";
import { Controller, useWatch } from "react-hook-form";

import {
  Box,
  CircularProgress,
  FormControl,
  FormHelperText,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from "@mui/material";

import MemberListItem from "components/members/MemberListItem";
import { useToast } from "components/Toast";

import { currentMembersAction } from "actions/members/current/server_action";
import { getFullUser } from "actions/users/get/full/server_action";

// cc / slo requesting in their own name have no club members to pick from
const ADMIN_ACCOUNTS = ["cc", "slo"];

/**
 * Point of contact for a transaction: a current member of the requesting
 * club (for cc / slo filing on behalf of a club, a member of that club).
 * Same flow as the event POC: pick a member, and give a phone number if
 * they have none saved yet.
 *
 * cid: the requesting club the member list is taken from.
 */
export default function TranPOC({ control, cid, hasPhone, setHasPhone }) {
  const { triggerToast } = useToast();
  const poc = useWatch({ control, name: "poc" });

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);

  // current members of the requesting club
  useEffect(() => {
    if (!cid) return;
    let stale = false;
    (async () => {
      setLoading(true);
      setMembers([]);
      let res;
      try {
        res = await currentMembersAction({ cid });
      } catch (e) {
        res = { ok: false, error: { messages: [e.message] } };
      }
      if (stale) return;
      if (res.ok) {
        setMembers(res.data);
      } else if (!ADMIN_ACCOUNTS.includes(cid)) {
        // cc / slo own accounts may simply have no member list
        triggerToast({
          title: "Unable to fetch members",
          messages: res.error?.messages,
          severity: "error",
        });
      }
      setLoading(false);
    })();
    return () => {
      stale = true;
    };
  }, [cid]);

  // does the selected member already have a phone number saved
  useEffect(() => {
    if (!poc) return;
    (async () => {
      const res = await getFullUser(poc);
      if (!res.ok) {
        triggerToast({
          title: "Unable to fetch phone number",
          messages: res.error.messages,
          severity: "error",
        });
      } else {
        setHasPhone(Boolean(res.data?.phone));
      }
    })();
  }, [poc]);

  const noMembers = !loading && members.length === 0;
  const optional = noMembers && ADMIN_ACCOUNTS.includes(cid);

  const validatePoc = (value) => {
    if (loading || optional) return true;
    if (noMembers) return "This club has no members to choose from";
    return Boolean(value) || "Select a member!";
  };

  return (
    <>
      <Controller
        name="poc"
        control={control}
        rules={{ validate: validatePoc }}
        render={({ field, fieldState: { error, invalid } }) => (
          <FormControl fullWidth error={invalid}>
            {!cid ? (
              <TextField
                disabled
                value="Select a club to choose a point of contact"
                variant="outlined"
                fullWidth
              />
            ) : loading ? (
              <Box sx={{ py: 2, display: "flex", justifyContent: "center" }}>
                <CircularProgress size={24} color="primary" />
              </Box>
            ) : noMembers ? (
              <TextField
                disabled
                value={
                  optional
                    ? "No members listed, a point of contact is not needed"
                    : "No approved current members found. Please add members to the club or wait for approval."
                }
                variant="outlined"
                fullWidth
              />
            ) : (
              <>
                <InputLabel id="tran-poc-label">Point of Contact *</InputLabel>
                <Select
                  {...field}
                  labelId="tran-poc-label"
                  label="Point of Contact *"
                  fullWidth
                  MenuProps={{ style: { maxHeight: 400 } }}
                >
                  {members.map((member) => (
                    <MenuItem
                      key={member._id}
                      value={member.uid}
                      component="div"
                    >
                      <MemberListItem uid={member.uid} />
                    </MenuItem>
                  ))}
                </Select>
              </>
            )}
            <FormHelperText>
              {error?.message ||
                "A member of the requesting club, whom SLO and CC can contact about this request"}
            </FormHelperText>
          </FormControl>
        )}
      />

      {noMembers || !poc || hasPhone ? null : (
        <Box sx={{ mt: 2 }}>
          <Controller
            name="poc_phone"
            control={control}
            defaultValue=""
            rules={{
              required: "POC Phone number is required!",
              validate: (value) =>
                !value ||
                isValidPhoneNumber(value, "IN") ||
                "Invalid Phone Number!",
            }}
            render={({ field, fieldState: { error, invalid } }) => (
              <TextField
                {...field}
                error={invalid}
                helperText={error?.message}
                label="Phone Number"
                variant="outlined"
                fullWidth
              />
            )}
          />
        </Box>
      )}
    </>
  );
}
